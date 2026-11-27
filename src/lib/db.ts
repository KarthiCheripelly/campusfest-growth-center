// Simple JSON-file database. data/seed.json = original cleaned dataset (never modified).
// data/db.json = live working copy that all edits are saved to.
import fs from "fs";
import path from "path";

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
export type DB = {
  event: Record<string, unknown>; targets: Target[]; campaigns: Campaign[]; daily: Daily[]; people: Person[];
  engagement: Engagement[]; registrations: Registration[]; regHistory: RegHistory[]; checkins: Checkin[];
  owners: { owner_id: string; owner_name: string }[]; tasks: Task[]; changelog: { at: string; what: string }[];
};

const DIR = path.join(process.cwd(), "data");
const SEED = path.join(DIR, "seed.json");
// On read-only hosts (e.g. serverless), fall back to /tmp so the demo still saves changes.
const LIVE = process.env.DB_PATH || path.join(DIR, "db.json");

let cache: DB | null = null;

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

export function load(): DB {
  if (cache) return cache;
  const file = fs.existsSync(LIVE) ? LIVE : SEED;
  const db = JSON.parse(fs.readFileSync(file, "utf8")) as DB;
  db.changelog ??= [];
  if (file === SEED && db.tasks.length === 0) db.tasks = starterTasks();
  cache = db;
  return db;
}

export function save(db: DB, what?: string) {
  if (what) db.changelog.unshift({ at: new Date().toISOString(), what });
  db.changelog = db.changelog.slice(0, 100);
  cache = db;
  fs.mkdirSync(path.dirname(LIVE), { recursive: true });
  fs.writeFileSync(LIVE, JSON.stringify(db));
}

export function reset() {
  if (fs.existsSync(LIVE)) fs.unlinkSync(LIVE);
  cache = null;
  return load();
}
