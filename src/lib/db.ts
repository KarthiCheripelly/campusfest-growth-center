// Data store.
//  - data/seed.json = original cleaned dataset (read-only, shipped with the app).
//  - The EDITABLE parts (campaigns, daily marketing, targets, tasks, change log) are saved separately:
//      * in Supabase (table app_state) when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set  -> survives deploys
//      * otherwise in a local file data/db-state.json (or DB_PATH)                            -> local development
//  People, registrations and check-ins are historical records and stay read-only from the seed.
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

export type Campaign = {
  campaign_id: string; campaign_name: string; channel: string; target_audience: string;
  objective: string; owner_id: string | null; owner_name: string | null;
  planned_start_at: string; planned_end_at: string; created_at: string;
  status: "active" | "paused" | "stopped" | "planned"; budget_inr: number; notes: string;
};
export type Daily = {
  activity_id: string; campaign_id: string; activity_date: string; impressions: number; clicks: number;
  reported_reach: number; landing_page_sessions: number; registration_starts: number; marketing_spend_inr: number;
};
export type Person = { person_id: string; person_type: string; first_seen_at: string; first_touch_source: string; first_campaign_id: string | null };
export type Engagement = { interaction_id: string; person_id: string; campaign_id: string | null; occurred_at: string; event_type: string };
export type Registration = { registration_id: string; person_id: string; campaign_id: string | null; registered_at: string; status: string };
export type RegHistory = { history_id: string; registration_id: string; status: string; effective_at: string };
export type Checkin = { event_id: string; person_id: string; registration_id: string | null; campaign_id: string | null; occurred_at: string; result: string; verification: string; source: string };
export type Target = { effective_at: string; identified_external_people_goal: number; registration_goal: number; unique_external_visitors_goal: number; marketing_budget_inr: number; target_version: string };
export type Task = {
  task_id: string; title: string; campaign_id: string | null; owner_name: string; due_date: string;
  status: "todo" | "in_progress" | "done"; priority: "high" | "medium" | "low"; source: "manual" | "ai_copilot";
  reason: string; created_at: string;
};
type Editable = { campaigns: Campaign[]; daily: Daily[]; targets: Target[]; tasks: Task[]; changelog: { at: string; what: string }[] };
export type DB = Editable & {
  event: Record<string, unknown>; people: Person[]; engagement: Engagement[]; registrations: Registration[];
  regHistory: RegHistory[]; checkins: Checkin[]; owners: { owner_id: string; owner_name: string }[];
};

const SEED = path.join(process.cwd(), "data", "seed.json");
const LOCAL = process.env.DB_PATH || path.join(process.cwd(), "data", "db-state.json");
const ROW_ID = "main";

let seedCache: DB | null = null;
function seed(): DB {
  seedCache ??= JSON.parse(fs.readFileSync(SEED, "utf8")) as DB;
  return seedCache;
}

const sb = process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY
  // Use only the origin, in case the URL was copied with a path like /rest/v1/.
  ? createClient(new URL(process.env.SUPABASE_URL.trim()).origin, process.env.SUPABASE_SERVICE_ROLE_KEY.trim(), { auth: { persistSession: false } })
  : null;
export const storageMode = sb ? "supabase" : "local-file";

async function readState(): Promise<Editable | null> {
  if (sb) {
    const { data, error } = await sb.from("app_state").select("data").eq("id", ROW_ID).maybeSingle();
    if (error) throw new Error(`Supabase read failed: ${error.message}`);
    return (data?.data as Editable) ?? null;
  }
  return fs.existsSync(LOCAL) ? (JSON.parse(fs.readFileSync(LOCAL, "utf8")) as Editable) : null;
}

async function writeState(s: Editable | null) {
  if (sb) {
    const { error } = s
      ? await sb.from("app_state").upsert({ id: ROW_ID, data: s, updated_at: new Date().toISOString() })
      : await sb.from("app_state").delete().eq("id", ROW_ID);
    if (error) throw new Error(`Supabase write failed: ${error.message}`);
    return;
  }
  if (!s) { if (fs.existsSync(LOCAL)) fs.unlinkSync(LOCAL); return; }
  fs.mkdirSync(path.dirname(LOCAL), { recursive: true });
  fs.writeFileSync(LOCAL, JSON.stringify(s));
}

function starterTasks(): Task[] {
  const now = new Date().toISOString();
  const t = (id: string, title: string, cid: string, owner: string, due: string, status: Task["status"], priority: Task["priority"]): Task =>
    ({ task_id: id, title, campaign_id: cid, owner_name: owner, due_date: due, status, priority, source: "manual", reason: "", created_at: now });
  return [
    t("T-001", "Brief 20 new campus ambassadors for next festival cycle", "C01", "Meera Iyer", "2026-12-15", "in_progress", "high"),
    t("T-002", "Review Paid Social creatives with low sign-up rate", "C02", "Arjun Verma", "2026-12-10", "todo", "medium"),
    t("T-003", "Sign MoUs with 5 more college fest committees", "C04", "Meera Iyer", "2026-12-20", "todo", "high"),
    t("T-004", "Add 'bring a friend' reward to referral flow", "C05", "Dev Malhotra", "2026-12-18", "todo", "medium"),
  ];
}

// Fresh copy on every call, so multiple server instances always see the latest saved state.
export async function load(): Promise<DB> {
  const s = seed();
  const state = await readState();
  const editable: Editable = state ?? structuredClone({ campaigns: s.campaigns, daily: s.daily, targets: s.targets, tasks: starterTasks(), changelog: [] });
  return { ...s, ...editable };
}

export async function save(db: DB, what?: string) {
  if (what) db.changelog.unshift({ at: new Date().toISOString(), what });
  db.changelog = db.changelog.slice(0, 100);
  await writeState({ campaigns: db.campaigns, daily: db.daily, targets: db.targets, tasks: db.tasks, changelog: db.changelog });
}

export async function reset() { await writeState(null); }
