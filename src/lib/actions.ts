// Every change to the data goes through here, so the dashboard and the chatbot always see the same saved state.
import { load, save, reset, type Task, type Campaign, type Daily, type Target } from "./db";

export type Action =
  | { action: "createTask"; task: Partial<Task> }
  | { action: "updateTask"; task_id: string; patch: Partial<Task> }
  | { action: "deleteTask"; task_id: string }
  | { action: "updateCampaign"; campaign_id: string; patch: Partial<Campaign> }
  | { action: "createCampaign"; campaign: Partial<Campaign> }
  | { action: "upsertDaily"; row: Partial<Daily> }
  | { action: "deleteDaily"; activity_id: string }
  | { action: "setTarget"; target: Partial<Target> }
  | { action: "reset" };

const num = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));

export async function applyAction(a: Action) {
  if (a.action === "reset") { await reset(); return { ok: true, message: "Data reset to the original dataset." }; }
  const db = await load();
  switch (a.action) {
    case "createTask": {
      const n = db.tasks.reduce((m, t) => Math.max(m, Number(t.task_id.split("-")[1]) || 0), 0) + 1;
      if (!a.task.title?.trim()) throw new Error("Task title is required");
      const t: Task = {
        task_id: `T-${String(n).padStart(3, "0")}`, title: a.task.title.trim(), campaign_id: a.task.campaign_id || null,
        owner_name: a.task.owner_name || "Unassigned", due_date: a.task.due_date || "", status: a.task.status || "todo",
        priority: a.task.priority || "medium", source: a.task.source || "manual", reason: a.task.reason || "",
        created_at: new Date().toISOString(),
      };
      db.tasks.push(t); await save(db, `Task ${t.task_id} created: ${t.title}`); return { ok: true, task: t };
    }
    case "updateTask": {
      const t = db.tasks.find((x) => x.task_id === a.task_id); if (!t) throw new Error("Task not found");
      Object.assign(t, a.patch, { task_id: t.task_id }); await save(db, `Task ${t.task_id} updated`); return { ok: true, task: t };
    }
    case "deleteTask": { db.tasks = db.tasks.filter((x) => x.task_id !== a.task_id); await save(db, `Task ${a.task_id} deleted`); return { ok: true }; }
    case "updateCampaign": {
      const c = db.campaigns.find((x) => x.campaign_id === a.campaign_id); if (!c) throw new Error("Campaign not found");
      const p = { ...a.patch }; if (p.budget_inr !== undefined) p.budget_inr = num(p.budget_inr);
      if (p.owner_name !== undefined) p.owner_id = db.owners.find((o) => o.owner_name === p.owner_name)?.owner_id ?? null;
      Object.assign(c, p, { campaign_id: c.campaign_id }); await save(db, `Campaign ${c.campaign_name} updated: ${Object.keys(p).join(", ")}`); return { ok: true, campaign: c };
    }
    case "createCampaign": {
      if (!a.campaign.campaign_name?.trim()) throw new Error("Campaign name is required");
      const n = db.campaigns.reduce((m, c) => Math.max(m, Number(c.campaign_id.slice(1)) || 0), 0) + 1;
      const c: Campaign = {
        campaign_id: `C${String(n).padStart(2, "0")}`, campaign_name: a.campaign.campaign_name.trim(), channel: a.campaign.channel || "other",
        target_audience: a.campaign.target_audience || "", objective: a.campaign.objective || "", owner_name: a.campaign.owner_name || null,
        owner_id: db.owners.find((o) => o.owner_name === a.campaign.owner_name)?.owner_id ?? null,
        created_at: new Date().toISOString(), planned_start_at: a.campaign.planned_start_at || "", planned_end_at: a.campaign.planned_end_at || "",
        status: a.campaign.status || "planned", budget_inr: num(a.campaign.budget_inr), notes: a.campaign.notes || "",
      };
      db.campaigns.push(c); await save(db, `Campaign ${c.campaign_name} created`); return { ok: true, campaign: c };
    }
    case "upsertDaily": {
      const r = a.row; if (!r.campaign_id || !r.activity_date) throw new Error("campaign_id and activity_date are required");
      const id = r.activity_id || `AD-${r.campaign_id}-${r.activity_date.slice(5, 7)}${r.activity_date.slice(8, 10)}`;
      const row: Daily = { activity_id: id, campaign_id: r.campaign_id, activity_date: r.activity_date.slice(0, 10),
        impressions: num(r.impressions), clicks: num(r.clicks), reported_reach: num(r.reported_reach), landing_page_sessions: num(r.landing_page_sessions),
        registration_starts: num(r.registration_starts), marketing_spend_inr: num(r.marketing_spend_inr) };
      const i = db.daily.findIndex((x) => x.activity_id === id);
      if (i >= 0) db.daily[i] = row; else db.daily.push(row);
      await save(db, `Daily data ${i >= 0 ? "edited" : "added"}: ${id}`); return { ok: true, row };
    }
    case "deleteDaily": { db.daily = db.daily.filter((x) => x.activity_id !== a.activity_id); await save(db, `Daily row ${a.activity_id} deleted`); return { ok: true }; }
    case "setTarget": {
      const cur = [...db.targets].sort((x, y) => x.effective_at.localeCompare(y.effective_at)).at(-1)!;
      const t: Target = { ...cur, ...Object.fromEntries(Object.entries(a.target).map(([k, v]) => [k, k === "target_version" ? v : num(v)])),
        effective_at: new Date().toISOString().slice(0, 19), target_version: (a.target.target_version as string) || "Manual update" } as Target;
      db.targets.push(t); await save(db, `New target version: ${t.target_version}`); return { ok: true, target: t };
    }
  }
}
