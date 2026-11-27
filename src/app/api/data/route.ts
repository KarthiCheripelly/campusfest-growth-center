import { load, storageMode } from "@/lib/db";
import { overview, weeklyTrend, projectBudget } from "@/lib/metrics";

export async function GET(req: Request) {
  const db = await load();
  const u = new URL(req.url);
  const campaign = u.searchParams.get("campaign") || undefined;
  const budgets = u.searchParams.get("budgets");
  return Response.json({
    ...overview(db),
    trend: weeklyTrend(db, campaign), trendAll: weeklyTrend(db),
    projection: projectBudget(db, budgets ? JSON.parse(budgets) : {}),
    storageMode, tasks: db.tasks, campaignsRaw: db.campaigns, owners: db.owners, changelog: db.changelog.slice(0, 20),
    daily: campaign ? db.daily.filter((d) => d.campaign_id === campaign).sort((a, b) => b.activity_date.localeCompare(a.activity_date)) : [],
  });
}
