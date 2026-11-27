// AI Growth Analyst. Claude answers ONLY by calling tools that read the live saved data,
// so answers change when the data changes. Write actions are proposals the user must confirm.
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, ThinkingLevel, type Content } from "@google/genai";
import { load } from "@/lib/db";
import { overview, campaignMetrics, weeklyTrend, projectBudget, externalIds } from "@/lib/metrics";

export const maxDuration = 300;

type Msg = Anthropic.Beta.Messages.BetaMessageParam;
type Tool = Anthropic.Beta.Messages.BetaTool;

const SYSTEM = `You are the Growth Analyst inside "CampusFest Growth Center", the command center for an ATTENDEE-GROWTH campaign (Challenge A: maximise people who actually attend the festival).

Ground rules:
- Answer ONLY from tool results. Always call a tool before stating a number; never use outside knowledge for facts about this festival. Data changes while the app runs, so re-query rather than reusing numbers from earlier turns when precision matters.
- Use the calculate tool for any arithmetic beyond trivial, and show the formula briefly.
- Definitions: "attendee" = unique EXTERNAL person with an admitted + verified check-in. Internal, staff and test people, denied/pending/unverified scans and repeat scans are excluded. Campaign attribution = the campaign recorded on the person's first touch / registration / check-in record. Walk-ins have no campaign.
- Clearly separate EVIDENCE (from data) from ASSUMPTIONS or judgement. Label them.
- If the data cannot answer (e.g. ages, gender, colleges, cities, ticket revenue, sponsor deals, satisfaction, anything about future events, or causal claims like "ads caused X extra attendees"), say so plainly, explain what data is missing, and offer the closest thing the data CAN show. Never invent numbers.
- Note that impressions/clicks/reach are anonymous counts; they are not unique people.
- When recommending, say what to scale / fix / stop, why (cite the numbers), and the expected effect with its assumption.
- Task due dates must be AFTER today's date (default: 7 days from today) — never use 2025 event dates as deadlines.
- To turn a recommendation into work, call propose_task (or propose_campaign_change). This only PROPOSES; the user clicks Confirm in the UI to save. Never say a task is saved unless the user tells you they confirmed it.
- ANSWER FORMAT (Markdown, rendered in a narrow chat panel ~400px wide):
  1. Start with a one-sentence **bold direct answer** (the conclusion, with the key number).
  2. Then the supporting numbers: bullets, or a table only when comparing 3+ items. Tables: max 3 columns, short headers, use campaign NAMES (no IDs like C02).
  3. If useful, a short **Recommendation:** line (what to do next and expected effect).
  4. Put assumptions or data gaps in one short line starting with *Note:* in italics.
  Keep it under ~150 words. No headings larger than ###. No filler like "Great question" or "Based on the data provided". Plain, simple English. Indian Rupee as ₹, Indian number format (1,00,000). Today's date is ${new Date().toISOString().slice(0, 10)}; the dataset covers CampusFest 2025 (event 12–13 Apr 2025).`;

const obj = (properties: Record<string, unknown>, required: string[] = []) =>
  ({ type: "object" as const, properties, required, additionalProperties: false });

const TOOLS: Tool[] = [
  { name: "get_overview", description: "Whole-festival totals, funnel (views→clicks→people→registrations→confirmed→attended), conversion rates, cost per attendee, current target vs actual, and target history.", input_schema: obj({}) },
  { name: "get_campaigns", description: "Per-campaign metrics: spend, budget, clicks, people, registrations, statuses, attendees, conversion rates, cost per registration/attendee, rule-based verdict (scale/fix/stop/watch) and bottleneck. Optionally filter to one campaign_id (C01..).", input_schema: obj({ campaign_id: { type: "string" } }) },
  { name: "get_weekly_trend", description: "Week-by-week spend, clicks, newly identified people and registrations, for one campaign or all.", input_schema: obj({ campaign_id: { type: "string" } }) },
  { name: "query_data", description: "Flexible count/sum over raw tables for questions the other tools don't cover. Tables: people(person_type, first_touch_source, first_campaign_id, first_seen_at), registrations(campaign_id, status, registered_at; external only), checkins(campaign_id, result, verification, source, occurred_at), engagement(campaign_id, event_type, occurred_at), daily(campaign_id, activity_date, impressions, clicks, reported_reach, landing_page_sessions, registration_starts, marketing_spend_inr). Returns count, or grouped counts, or sum of a numeric field.",
    input_schema: obj({
      table: { type: "string", enum: ["people", "registrations", "checkins", "engagement", "daily"] },
      filters: { type: "object", description: "Exact-match filters, e.g. {\"campaign_id\":\"C02\",\"event_type\":\"opted_out\"}", additionalProperties: { type: "string" } },
      date_from: { type: "string", description: "YYYY-MM-DD inclusive, on the table's date field" },
      date_to: { type: "string", description: "YYYY-MM-DD inclusive" },
      group_by: { type: "string" },
      sum_field: { type: "string" },
    }, ["table"]) },
  { name: "what_if_budget", description: "Project attendees if campaign budgets change. Input map of campaign_id -> new total spend in ₹. Uses each campaign's historical cost per attendee with diminishing returns (each doubling of spend ~30% less efficient). This is a MODEL ASSUMPTION, not evidence.", input_schema: obj({ budgets: { type: "object", additionalProperties: { type: "number" } } }, ["budgets"]) },
  { name: "list_tasks", description: "List action-items/tasks with owner, due date, status, priority, linked campaign.", input_schema: obj({ status: { type: "string" }, campaign_id: { type: "string" } }) },
  { name: "calculate", description: "Evaluate an arithmetic expression exactly (+ - * / % parentheses, decimals).", input_schema: obj({ expression: { type: "string" } }, ["expression"]) },
  { name: "propose_task", description: "Propose a new task for the user to confirm in the UI. Not saved until they confirm.",
    input_schema: obj({ title: { type: "string" }, campaign_id: { type: "string" }, owner_name: { type: "string" }, due_date: { type: "string", description: "YYYY-MM-DD" }, priority: { type: "string", enum: ["high", "medium", "low"] }, reason: { type: "string", description: "Data-backed reason" } }, ["title", "priority", "reason"]) },
  { name: "propose_campaign_change", description: "Propose changing a campaign's status (active/paused/stopped/planned) or budget_inr, for the user to confirm.",
    input_schema: obj({ campaign_id: { type: "string" }, status: { type: "string", enum: ["active", "paused", "stopped", "planned"] }, budget_inr: { type: "number" }, reason: { type: "string" } }, ["campaign_id", "reason"]) },
];

function calc(expr: string) {
  if (!/^[\d\s+\-*/%().]+$/.test(expr)) throw new Error("Only numbers and + - * / % ( ) allowed");
  const v = Function(`"use strict";return (${expr})`)();
  if (typeof v !== "number" || !isFinite(v)) throw new Error("Not a finite number");
  return Math.round(v * 10000) / 10000;
}

async function queryData(i: { table: string; filters?: Record<string, string>; date_from?: string; date_to?: string; group_by?: string; sum_field?: string }) {
  const db = await load();
  const ext = externalIds(db);
  const dateField: Record<string, string> = { people: "first_seen_at", registrations: "registered_at", checkins: "occurred_at", engagement: "occurred_at", daily: "activity_date" };
  let rows: Record<string, unknown>[] = ({
    people: db.people, registrations: db.registrations.filter((r) => ext.has(r.person_id)), checkins: db.checkins, engagement: db.engagement, daily: db.daily,
  } as Record<string, Record<string, unknown>[]>)[i.table];
  if (!rows) throw new Error("Unknown table");
  const fields = Object.keys(rows[0] ?? {});
  for (const [k, v] of Object.entries(i.filters ?? {})) {
    if (!fields.includes(k)) throw new Error(`Field '${k}' does not exist in ${i.table}. Available: ${fields.join(", ")}`);
    rows = rows.filter((r) => String(r[k] ?? "null") === v);
  }
  const df = dateField[i.table];
  if (i.date_from) rows = rows.filter((r) => String(r[df]).slice(0, 10) >= i.date_from!);
  if (i.date_to) rows = rows.filter((r) => String(r[df]).slice(0, 10) <= i.date_to!);
  if (i.sum_field && !fields.includes(i.sum_field)) throw new Error(`Field '${i.sum_field}' does not exist. Available: ${fields.join(", ")}`);
  const agg = (rs: Record<string, unknown>[]) => i.sum_field ? { rows: rs.length, sum: rs.reduce((s, r) => s + (Number(r[i.sum_field!]) || 0), 0) } : rs.length;
  if (i.group_by) {
    if (!fields.includes(i.group_by)) throw new Error(`Field '${i.group_by}' does not exist. Available: ${fields.join(", ")}`);
    const g: Record<string, Record<string, unknown>[]> = {};
    for (const r of rows) (g[String(r[i.group_by] ?? "null")] ??= []).push(r);
    return { table: i.table, groups: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, agg(v)])) };
  }
  return { table: i.table, result: agg(rows), note: i.table === "checkins" ? "Raw scan rows, not unique attendees. Use get_overview for unique verified attendees." : undefined };
}

type Proposal = { id: string; kind: "task" | "campaign"; payload: Record<string, unknown> };

async function runTool(name: string, input: Record<string, unknown>, proposals: Proposal[]) {
  const db = await load();
  switch (name) {
    case "get_overview": { const o = overview(db); return { totals: o.totals, funnel: o.funnel, rates: o.rates, vsTarget: o.vsTarget, current_target: o.target, target_history: o.targets }; }
    case "get_campaigns": { const rows = campaignMetrics(db); const id = input.campaign_id as string | undefined;
      const out = id ? rows.filter((r) => r.campaign_id === id) : rows; if (id && !out.length) throw new Error(`No campaign ${id}. Valid: ${rows.map((r) => r.campaign_id + " " + r.campaign_name).join(", ")}`);
      return { campaigns: out, campaign_details: db.campaigns.filter((c) => !id || c.campaign_id === id).map((c) => ({ id: c.campaign_id, audience: c.target_audience, objective: c.objective, notes: c.notes, planned_start_at: c.planned_start_at, planned_end_at: c.planned_end_at })) }; }
    case "get_weekly_trend": return weeklyTrend(db, input.campaign_id as string | undefined);
    case "query_data": return await queryData(input as Parameters<typeof queryData>[0]);
    case "what_if_budget": { const p = projectBudget(db, input.budgets as Record<string, number>);
      return { rows: p, total_now: p.reduce((s, x) => s + x.attendees, 0), total_projected: p.reduce((s, x) => s + x.projected_attendees, 0), assumption: "Historical cost per attendee; ~30% efficiency loss per doubling of spend; ignores capacity and saturation of audience." }; }
    case "list_tasks": return db.tasks.filter((t) => (!input.status || t.status === input.status) && (!input.campaign_id || t.campaign_id === input.campaign_id));
    case "calculate": return { expression: input.expression, result: calc(String(input.expression)) };
    case "propose_task": case "propose_campaign_change": {
      if (name === "propose_campaign_change" && !db.campaigns.some((c) => c.campaign_id === input.campaign_id)) throw new Error("Unknown campaign_id");
      const id = `P${Date.now().toString(36)}${proposals.length}`;
      proposals.push({ id, kind: name === "propose_task" ? "task" : "campaign", payload: input });
      return { proposal_id: id, status: "Shown to the user with a Confirm button. NOT saved yet." };
    }
  }
  throw new Error(`Unknown tool ${name}`);
}

// Provider: Gemini if GEMINI_API_KEY is set (free tier), otherwise Claude. Same tools, same rules.
export async function POST(req: Request) {
  const { history = [], message } = (await req.json()) as { history: unknown[]; message: string };
  if (process.env.GEMINI_API_KEY) return runGemini(history as Content[], message);
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN)
    return Response.json({ error: "No AI key set. Add GEMINI_API_KEY (or ANTHROPIC_API_KEY) to .env.local and restart." }, { status: 500 });
  return runClaude(history as Msg[], message);
}

async function runGemini(history: Content[], message: string) {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const contents: Content[] = [...history, { role: "user", parts: [{ text: message }] }];
  const proposals: Proposal[] = [];
  const toolsUsed: string[] = [];
  const functionDeclarations = TOOLS.map((t) => ({ name: t.name, description: t.description, parametersJsonSchema: t.input_schema }));
  try {
    for (let step = 0; step < 12; step++) {
      // Free-tier models are sometimes overloaded (503) — retry, then fall back to sibling models.
      const models = [model, "gemini-3.5-flash", "gemini-3.8-flash"].filter((m, i, a) => a.indexOf(m) === i);
      let res: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      for (let attempt = 0; !res; attempt++) {
        const m = models[Math.min(Math.floor(attempt / 2), models.length - 1)], t0 = Date.now();
        try { res = await ai.models.generateContent({ model: m, contents, config: { systemInstruction: SYSTEM, tools: [{ functionDeclarations }], thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }, httpOptions: { timeout: 45000 } } });
          console.log(`[chat] step ${step} ${m} ${Date.now() - t0}ms calls=${(res.functionCalls ?? []).map((c) => c.name).join(",") || "none"}`); }
        catch (e) {
          const st = (e as { status?: number }).status;
          console.log(`[chat] step ${step} ${m} failed ${st} after ${Date.now() - t0}ms`);
          if ((st !== 503 && st !== 500 && st !== 504 && st !== undefined) || attempt >= models.length * 2 - 1) throw e;
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
      const content = res.candidates?.[0]?.content;
      if (!content) return Response.json({ reply: "The AI returned no answer (it may have been blocked). Please rephrase.", history: contents, proposals, toolsUsed });
      contents.push(content); // pushed back unchanged so Gemini's thought signatures stay valid
      const calls = res.functionCalls ?? [];
      if (!calls.length) return Response.json({ reply: (res.text ?? "").trim(), history: contents, proposals, toolsUsed });
      const parts = [];
      for (const c of calls) {
        const name = c.name ?? ""; toolsUsed.push(name);
        let response: Record<string, unknown>;
        try { response = { result: await runTool(name, (c.args ?? {}) as Record<string, unknown>, proposals) }; }
        catch (e) { response = { error: (e as Error).message }; }
        parts.push({ functionResponse: { id: c.id, name, response } });
      }
      contents.push({ role: "user", parts });
    }
    return Response.json({ reply: "I needed too many steps for that. Please break the question into smaller parts.", history: contents, proposals, toolsUsed });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 429) return Response.json({ error: "Free Gemini limit reached for now — wait a minute and try again." }, { status: 429 });
    return Response.json({ error: `AI service error: ${(e as Error).message.slice(0, 300)}` }, { status: 502 });
  }
}

async function runClaude(history: Msg[], message: string) {
  const client = new Anthropic();
  const messages: Msg[] = [...history, { role: "user", content: message }];
  const proposals: Proposal[] = [];
  const toolsUsed: string[] = [];
  try {
    for (let step = 0; step < 12; step++) {
      const res = await client.beta.messages.create({
        model: "claude-opus-5-5", max_tokens: 16000, system: SYSTEM, tools: TOOLS, messages,
        output_config: { effort: "medium" },
        betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
      });
      messages.push({ role: "assistant", content: res.content });
      if (res.stop_reason === "refusal") return Response.json({ reply: "I can't help with that request.", history: messages, proposals, toolsUsed });
      if (res.stop_reason === "pause_turn") continue;
      const uses = res.content.filter((b): b is Anthropic.Beta.Messages.BetaToolUseBlock => b.type === "tool_use");
      if (res.stop_reason !== "tool_use" || !uses.length) {
        const reply = res.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("\n").trim();
        return Response.json({ reply: reply || (res.stop_reason === "max_tokens" ? "(Answer was cut off — please ask a narrower question.)" : ""), history: messages, proposals, toolsUsed });
      }
      const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
      for (const u of uses) {
        toolsUsed.push(u.name);
        try { results.push({ type: "tool_result", tool_use_id: u.id, content: JSON.stringify(await runTool(u.name, u.input as Record<string, unknown>, proposals)) }); }
        catch (e) { results.push({ type: "tool_result", tool_use_id: u.id, content: (e as Error).message, is_error: true }); }
      }
      messages.push({ role: "user", content: results });
    }
    return Response.json({ reply: "I needed too many steps for that. Please break the question into smaller parts.", history: messages, proposals, toolsUsed });
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) return Response.json({ error: "Invalid Anthropic API key." }, { status: 500 });
    if (e instanceof Anthropic.RateLimitError) return Response.json({ error: "Rate limited by the AI service, try again in a moment." }, { status: 429 });
    if (e instanceof Anthropic.APIError) return Response.json({ error: `AI service error: ${e.message}` }, { status: 502 });
    throw e;
  }
}
