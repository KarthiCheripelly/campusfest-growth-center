// All analytics are computed live from the database on every request.
// Definitions (from the dataset's own guidance):
//  - "People"       = identified EXTERNAL people (internal / staff / test excluded), by first campaign touch
//  - "Registrations"= registrations by external people, latest status version counts
//  - "Attendees"    = UNIQUE external people with a check-in that is result=admitted AND verification=verified
//                     (denied / pending / unverified scans and repeat scans of the same person are not counted)
import type { DB, Campaign } from "./db";

export type CampaignMetrics = {
  campaign_id: string; campaign_name: string; channel: string; owner_name: string | null; status: Campaign["status"];
  budget_inr: number; spend: number; impressions: number; clicks: number; sessions: number; reg_starts_anon: number;
  people: number; registrations: number; confirmed: number; cancelled: number; waitlisted: number; attendees: number;
  ctr: number; people_per_click: number; reg_rate: number; showup_rate: number; people_to_attendee: number;
  cost_per_registration: number | null; cost_per_attendee: number | null; budget_used: number;
  verdict: "scale" | "fix" | "stop" | "watch"; verdict_reason: string; bottleneck: string;
};

const r = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const pct = (a: number, b: number) => (b ? r((a / b) * 100) : 0);

export function externalIds(db: DB) {
  return new Set(db.people.filter((p) => p.person_type === "external").map((p) => p.person_id));
}

export function currentTarget(db: DB, asOf = new Date().toISOString()) {
  const sorted = [...db.targets].sort((a, b) => a.effective_at.localeCompare(b.effective_at));
  return sorted.filter((t) => t.effective_at <= asOf).at(-1) ?? sorted[0];
}

export function attendeeSet(db: DB) {
  const ext = externalIds(db);
  const byPerson = new Map<string, string | null>(); // person -> campaign of first valid admission
  for (const c of [...db.checkins].sort((a, b) => a.occurred_at.localeCompare(b.occurred_at))) {
    if (c.result === "admitted" && c.verification === "verified" && ext.has(c.person_id) && !byPerson.has(c.person_id))
      byPerson.set(c.person_id, c.campaign_id);
  }
  return byPerson;
}

export function campaignMetrics(db: DB): CampaignMetrics[] {
  const ext = externalIds(db);
  const att = attendeeSet(db);
  const rows = db.campaigns.map((c) => {
    const d = db.daily.filter((x) => x.campaign_id === c.campaign_id);
    const sum = (k: keyof (typeof d)[number]) => d.reduce((s, x) => s + (Number(x[k]) || 0), 0);
    const spend = sum("marketing_spend_inr"), clicks = sum("clicks"), impressions = sum("impressions");
    const people = db.people.filter((p) => p.person_type === "external" && p.first_campaign_id === c.campaign_id).length;
    const regs = db.registrations.filter((x) => x.campaign_id === c.campaign_id && ext.has(x.person_id));
    const attendees = [...att.values()].filter((v) => v === c.campaign_id).length;
    const confirmed = regs.filter((x) => x.status === "confirmed").length;
    return {
      campaign_id: c.campaign_id, campaign_name: c.campaign_name, channel: c.channel, owner_name: c.owner_name,
      status: c.status, budget_inr: c.budget_inr, spend, impressions, clicks,
      sessions: sum("landing_page_sessions"), reg_starts_anon: sum("registration_starts"),
      people, registrations: regs.length, confirmed,
      cancelled: regs.filter((x) => x.status === "cancelled").length,
      waitlisted: regs.filter((x) => x.status === "waitlisted").length, attendees,
      ctr: pct(clicks, impressions), people_per_click: pct(people, clicks), reg_rate: pct(regs.length, people),
      showup_rate: pct(attendees, regs.length), people_to_attendee: pct(attendees, people),
      cost_per_registration: regs.length ? Math.round(spend / regs.length) : null,
      cost_per_attendee: attendees ? Math.round(spend / attendees) : null,
      budget_used: pct(spend, c.budget_inr),
      verdict: "watch" as CampaignMetrics["verdict"], verdict_reason: "", bottleneck: "",
    };
  });

  // Verdict rules (documented in README): compare each campaign to the all-campaign average.
  const tot = rows.reduce((a, x) => ({ s: a.s + x.spend, at: a.at + x.attendees, rg: a.rg + x.registrations, p: a.p + x.people }), { s: 0, at: 0, rg: 0, p: 0 });
  const avgCpa = tot.at ? tot.s / tot.at : 0;
  const avgReg = tot.p ? (tot.rg / tot.p) * 100 : 0;
  const avgShow = tot.rg ? (tot.at / tot.rg) * 100 : 0;
  for (const x of rows) {
    const regGap = x.reg_rate - avgReg, showGap = x.showup_rate - avgShow;
    x.bottleneck = x.people === 0 ? "No identified people yet" :
      regGap >= 0 && showGap >= 0 ? `None — both sign-up (${x.reg_rate}%) and show-up (${x.showup_rate}%) beat average` :
      regGap < showGap ? `Sign-up step (${x.reg_rate}% of people register vs ${r(avgReg)}% avg)` :
      `Show-up step (${x.showup_rate}% of sign-ups attend vs ${r(avgShow)}% avg)`;
    if (!x.cost_per_attendee) { x.verdict = "watch"; x.verdict_reason = "No attendees recorded yet — not enough evidence."; continue; }
    const ratio = x.cost_per_attendee / avgCpa;
    if (ratio <= 0.8 && x.showup_rate >= avgShow - 5) { x.verdict = "scale"; x.verdict_reason = `Cost per attendee ₹${x.cost_per_attendee} is ${Math.round((1 - ratio) * 100)}% below average (₹${Math.round(avgCpa)}).`; }
    else if (ratio >= 1.5) { x.verdict = "stop"; x.verdict_reason = `Cost per attendee ₹${x.cost_per_attendee} is ${Math.round((ratio - 1) * 100)}% above average (₹${Math.round(avgCpa)}). Cut or rework.`; }
    else if (ratio >= 1.15 || x.showup_rate < avgShow - 10) { x.verdict = "fix"; x.verdict_reason = `Costs ${Math.round((ratio - 1) * 100)}% vs average; weakest point: ${x.bottleneck}.`; }
    else { x.verdict = "watch"; x.verdict_reason = `Close to average cost per attendee (₹${x.cost_per_attendee} vs ₹${Math.round(avgCpa)}).`; }
  }
  return rows;
}

export function overview(db: DB) {
  const rows = campaignMetrics(db);
  const ext = externalIds(db);
  const att = attendeeSet(db);
  const target = currentTarget(db);
  const extRegs = db.registrations.filter((x) => ext.has(x.person_id));
  const spend = rows.reduce((s, x) => s + x.spend, 0);
  const totals = {
    impressions: rows.reduce((s, x) => s + x.impressions, 0),
    clicks: rows.reduce((s, x) => s + x.clicks, 0),
    sessions: rows.reduce((s, x) => s + x.sessions, 0),
    people: ext.size,
    people_from_campaigns: rows.reduce((s, x) => s + x.people, 0),
    walk_in_people: db.people.filter((p) => p.person_type === "external" && !p.first_campaign_id).length,
    registrations: extRegs.length,
    confirmed: extRegs.filter((x) => x.status === "confirmed").length,
    cancelled: extRegs.filter((x) => x.status === "cancelled").length,
    attendees: att.size,
    no_shows: extRegs.filter((x) => !att.has(x.person_id)).length,
    attendees_from_campaigns: [...att.values()].filter(Boolean).length,
    walk_in_attendees: [...att.values()].filter((v) => !v).length,
    spend,
    denied_or_pending_scans: db.checkins.filter((c) => c.result !== "admitted" || c.verification !== "verified").length,
  };
  const funnel = [
    { stage: "Ad views (impressions)", value: totals.impressions },
    { stage: "Clicks", value: totals.clicks },
    { stage: "Identified people", value: totals.people },
    { stage: "Registrations", value: totals.registrations },
    { stage: "Confirmed", value: totals.confirmed },
    { stage: "Actually attended", value: totals.attendees },
  ];
  const vsTarget = [
    { metric: "Identified people", actual: totals.people, target: target.identified_external_people_goal },
    { metric: "Registrations", actual: totals.registrations, target: target.registration_goal },
    { metric: "Unique visitors", actual: totals.attendees, target: target.unique_external_visitors_goal },
    { metric: "Spend (₹)", actual: spend, target: target.marketing_budget_inr },
  ].map((x) => ({ ...x, pct_of_target: pct(x.actual, x.target), gap: x.target - x.actual }));
  return { totals, funnel, vsTarget, target, targets: db.targets, campaigns: rows,
    rates: {
      click_to_person: pct(totals.people_from_campaigns, totals.clicks),
      person_to_registration: pct(totals.registrations, totals.people),
      registration_to_attendee: pct(totals.attendees, totals.registrations),
      cost_per_attendee: totals.attendees ? Math.round(spend / totals.attendees) : null,
      cost_per_registration: totals.registrations ? Math.round(spend / totals.registrations) : null,
    },
  };
}

// Weekly trend for one campaign (or all). Week = ISO week starting Monday.
export function weeklyTrend(db: DB, campaignId?: string) {
  const ext = externalIds(db);
  const wk = (iso: string) => { const d = new Date(iso.slice(0, 10) + "T00:00:00Z"); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };
  const m = new Map<string, { week: string; spend: number; clicks: number; people: number; registrations: number }>();
  const get = (w: string) => { if (!m.has(w)) m.set(w, { week: w, spend: 0, clicks: 0, people: 0, registrations: 0 }); return m.get(w)!; };
  for (const d of db.daily) if (!campaignId || d.campaign_id === campaignId) { const g = get(wk(d.activity_date)); g.spend += d.marketing_spend_inr; g.clicks += d.clicks; }
  for (const p of db.people) if (p.person_type === "external" && (!campaignId || p.first_campaign_id === campaignId)) get(wk(p.first_seen_at)).people++;
  for (const x of db.registrations) if (ext.has(x.person_id) && (!campaignId || x.campaign_id === campaignId)) get(wk(x.registered_at)).registrations++;
  return [...m.values()].sort((a, b) => a.week.localeCompare(b.week));
}

// What-if planner: estimate extra attendees from moving budget. Assumption (stated in UI/README):
// each extra rupee in a channel buys attendees at that channel's historical cost per attendee,
// made 30% more expensive per doubling of spend (diminishing returns).
export function projectBudget(db: DB, newBudgets: Record<string, number>) {
  const rows = campaignMetrics(db);
  return rows.map((x) => {
    const nb = newBudgets[x.campaign_id] ?? x.spend;
    if (!x.cost_per_attendee || x.spend === 0) return { campaign_id: x.campaign_id, campaign_name: x.campaign_name, spend: x.spend, new_budget: nb, attendees: x.attendees, projected_attendees: x.attendees };
    const scale = nb / x.spend;
    const effective = scale >= 1 ? Math.pow(scale, Math.log2(1 / 1.3) + 1) : scale; // diminishing returns above current spend
    return { campaign_id: x.campaign_id, campaign_name: x.campaign_name, spend: x.spend, new_budget: nb, attendees: x.attendees, projected_attendees: Math.round(x.attendees * effective) };
  });
}
