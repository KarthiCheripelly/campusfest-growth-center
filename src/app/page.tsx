"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, Legend, CartesianGrid } from "recharts";
import Chat from "./Chat";
import { mutate } from "@/lib/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = any;
const inr = (n: number | null | undefined) => (n == null ? "—" : "₹" + Math.round(n).toLocaleString("en-IN"));
const fmt = (n: number | null | undefined) => (n == null ? "—" : Math.round(n).toLocaleString("en-IN"));
const TABS = ["Overview", "Campaigns", "Decide", "Tasks", "Data"] as const;


export default function Home() {
  const [d, setD] = useState<Data>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const [campaign, setCampaign] = useState("");
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const refresh = useCallback(async () => {
    const q = new URLSearchParams(); if (campaign) q.set("campaign", campaign);
    if (Object.keys(budgets).length) q.set("budgets", JSON.stringify(budgets));
    setD(await (await fetch("/api/data?" + q)).json());
  }, [campaign, budgets]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on filter change
  useEffect(() => { refresh(); }, [refresh]);

  if (!d) return <div className="p-10 text-slate-500">Loading…</div>;
  return (
    <div className="flex h-screen bg-slate-50 text-slate-800">
      <main className="flex-1 overflow-y-auto">
        <header className="sticky top-0 z-10 bg-white border-b px-6 py-3 flex items-center gap-6">
          <div><div className="font-bold text-lg">CampusFest Growth Center</div><div className="text-xs text-slate-500">Challenge A · Attendee growth · data: CampusFest 2025 (fictional)</div></div>
          <nav className="flex gap-1 ml-4">{TABS.map((t) => <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-md text-sm ${tab === t ? "bg-indigo-600 text-white" : "hover:bg-slate-100"}`}>{t}</button>)}</nav>
          <button className="ml-auto text-xs text-slate-500 underline" onClick={async () => { if (confirm("Reset all data and tasks to the original dataset?")) { await mutate({ action: "reset" }); refresh(); } }}>Reset data</button>
        </header>
        <div className="p-6 space-y-6">
          {tab === "Overview" && <Overview d={d} />}
          {tab === "Campaigns" && <Campaigns d={d} campaign={campaign} setCampaign={setCampaign} refresh={refresh} />}
          {tab === "Decide" && <Decide d={d} budgets={budgets} setBudgets={setBudgets} refresh={refresh} />}
          {tab === "Tasks" && <Tasks d={d} refresh={refresh} />}
          {tab === "Data" && <DataTab d={d} campaign={campaign} setCampaign={setCampaign} refresh={refresh} />}
        </div>
      </main>
      <Chat onDataChanged={refresh} campaigns={d.campaignsRaw} />
    </div>
  );
}

const Card = ({ title, children, className = "" }: { title?: string; children: React.ReactNode; className?: string }) =>
  <section className={`bg-white rounded-xl border p-4 ${className}`}>{title && <h2 className="font-semibold mb-3">{title}</h2>}{children}</section>;
const Badge = ({ v }: { v: string }) => {
  const c: Record<string, string> = { scale: "bg-green-100 text-green-800", fix: "bg-amber-100 text-amber-800", stop: "bg-red-100 text-red-800", watch: "bg-slate-100 text-slate-700",
    active: "bg-green-50 text-green-700", paused: "bg-amber-50 text-amber-700", stopped: "bg-red-50 text-red-700", planned: "bg-blue-50 text-blue-700",
    high: "bg-red-50 text-red-700", medium: "bg-amber-50 text-amber-700", low: "bg-slate-100", todo: "bg-slate-100", in_progress: "bg-blue-50 text-blue-700", done: "bg-green-50 text-green-700", ai_copilot: "bg-violet-100 text-violet-700" };
  return <span className={`px-2 py-0.5 rounded text-xs font-medium ${c[v] ?? "bg-slate-100"}`}>{v.replace("_", " ")}</span>;
};

function Overview({ d }: { d: Data }) {
  const t = d.totals;
  return <>
    <div className="grid grid-cols-5 gap-4">
      {d.vsTarget.map((x: any) => (
        <Card key={x.metric}><div className="text-xs text-slate-500">{x.metric}</div>
          <div className="text-2xl font-bold">{x.metric.includes("₹") ? inr(x.actual) : fmt(x.actual)}</div>
          <div className="text-xs text-slate-500">target {x.metric.includes("₹") ? inr(x.target) : fmt(x.target)}</div>
          <div className="h-1.5 bg-slate-100 rounded mt-2"><div className={`h-1.5 rounded ${x.pct_of_target >= 100 ? "bg-green-500" : "bg-indigo-500"}`} style={{ width: Math.min(100, x.pct_of_target) + "%" }} /></div>
          <div className="text-xs mt-1">{x.pct_of_target}% of target</div></Card>))}
      <Card><div className="text-xs text-slate-500">Cost per attendee</div><div className="text-2xl font-bold">{inr(d.rates.cost_per_attendee)}</div>
        <div className="text-xs text-slate-500 mt-1">Sign-up → attend: {d.rates.registration_to_attendee}%</div>
        <div className="text-xs text-slate-500">Person → sign-up: {d.rates.person_to_registration}%</div></Card>
    </div>
    <div className="grid grid-cols-2 gap-6">
      <Card title="Growth funnel (whole festival)">
        <div className="space-y-2">{d.funnel.map((f: any, i: number) => {
          const prev = i ? d.funnel[i - 1].value : null;
          return <div key={f.stage} className="flex items-center gap-3 text-sm">
            <div className="w-44 text-slate-600">{f.stage}</div>
            <div className="flex-1 bg-slate-100 rounded h-6 relative"><div className="bg-indigo-500 h-6 rounded" style={{ width: Math.max(2, (Math.log10(f.value + 1) / Math.log10(d.funnel[0].value + 1)) * 100) + "%" }} />
              <span className="absolute left-2 top-0.5 text-white text-xs font-semibold">{fmt(f.value)}</span></div>
            <div className="w-20 text-xs text-slate-500">{prev ? ((f.value / prev) * 100).toFixed(1) + "% kept" : ""}</div></div>; })}</div>
        <p className="text-xs text-slate-500 mt-3">Bars on a log scale. Views/clicks are anonymous counts; from &quot;people&quot; onwards these are real identified external people. Attended = unique, admitted & verified. {fmt(t.walk_in_attendees)} attendees were walk-ins (no campaign); {fmt(t.denied_or_pending_scans)} gate scans were denied/pending/unverified and not counted.</p>
      </Card>
      <Card title="Weekly trend (all campaigns)">
        <ResponsiveContainer width="100%" height={260}><LineChart data={d.trendAll}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="week" fontSize={10} /><YAxis fontSize={10} /><Tooltip /><Legend />
          <Line dataKey="people" stroke="#6366f1" name="New people" dot={false} /><Line dataKey="registrations" stroke="#10b981" name="Registrations" dot={false} /></LineChart></ResponsiveContainer>
      </Card>
    </div>
    <Card title="Attendees and cost per attendee by campaign">
      <ResponsiveContainer width="100%" height={240}><BarChart data={d.campaigns}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="campaign_name" fontSize={11} /><YAxis yAxisId="a" fontSize={10} /><YAxis yAxisId="b" orientation="right" fontSize={10} /><Tooltip /><Legend />
        <Bar yAxisId="a" dataKey="attendees" fill="#6366f1" name="Attendees" /><Bar yAxisId="b" dataKey="cost_per_attendee" fill="#f59e0b" name="₹ per attendee" /></BarChart></ResponsiveContainer>
    </Card>
    <Card title="Recent changes"><ul className="text-xs text-slate-600 space-y-1">{d.changelog.length ? d.changelog.map((c: any, i: number) => <li key={i}>{new Date(c.at).toLocaleString()} — {c.what}</li>) : <li>No edits yet (showing the original dataset).</li>}</ul></Card>
  </>;
}

function Campaigns({ d, campaign, setCampaign, refresh }: { d: Data; campaign: string; setCampaign: (s: string) => void; refresh: () => void }) {
  const [adding, setAdding] = useState(false);
  const raw = (id: string) => d.campaignsRaw.find((c: any) => c.campaign_id === id);
  return <>
    <Card title="Campaign scorecard">
      <div className="overflow-x-auto"><table className="w-full text-sm">
        <thead className="text-left text-xs text-slate-500 border-b"><tr>{["Campaign", "Owner", "Status", "Budget", "Spent", "Clicks", "People", "Sign-ups", "Attended", "Sign-up %", "Show-up %", "₹/sign-up", "₹/attendee", "Verdict"].map((h) => <th key={h} className="py-2 pr-3">{h}</th>)}</tr></thead>
        <tbody>{d.campaigns.map((c: any) => (
          <tr key={c.campaign_id} className={`border-b hover:bg-slate-50 cursor-pointer ${campaign === c.campaign_id ? "bg-indigo-50" : ""}`} onClick={() => setCampaign(campaign === c.campaign_id ? "" : c.campaign_id)}>
            <td className="py-2 pr-3 font-medium">{c.campaign_name}<div className="text-xs text-slate-400">{c.campaign_id} · {c.channel}</div></td>
            <td className="pr-3">{c.owner_name ?? "—"}</td><td className="pr-3"><Badge v={c.status} /></td>
            <td className="pr-3">{inr(c.budget_inr)}</td><td className="pr-3">{inr(c.spend)}<div className="text-xs text-slate-400">{c.budget_used}% used</div></td>
            <td className="pr-3">{fmt(c.clicks)}</td><td className="pr-3">{fmt(c.people)}</td><td className="pr-3">{fmt(c.registrations)}</td><td className="pr-3 font-semibold">{fmt(c.attendees)}</td>
            <td className="pr-3">{c.reg_rate}%</td><td className="pr-3">{c.showup_rate}%</td><td className="pr-3">{inr(c.cost_per_registration)}</td><td className="pr-3">{inr(c.cost_per_attendee)}</td>
            <td><Badge v={c.verdict} /></td></tr>))}</tbody></table></div>
      <div className="flex justify-between mt-3"><p className="text-xs text-slate-500">Click a row to see details and edit. Verdict rules: scale if ₹/attendee ≥20% below average; stop if ≥50% above; fix if ≥15% above or show-up 10 pts below average.</p>
        <button className="text-sm bg-indigo-600 text-white rounded px-3 py-1" onClick={() => setAdding(!adding)}>+ New campaign</button></div>
      {adding && <NewCampaign owners={d.owners} done={() => { setAdding(false); refresh(); }} />}
    </Card>
    {campaign && (() => { const c = d.campaigns.find((x: any) => x.campaign_id === campaign); const r = raw(campaign); if (!c) return null; return (
      <div className="grid grid-cols-3 gap-6">
        <Card title={`${c.campaign_name} — edit`}>
          <EditCampaign key={campaign + r.status + r.budget_inr} r={r} owners={d.owners} refresh={refresh} />
        </Card>
        <Card title="Diagnosis" className="col-span-2">
          <div className="text-sm space-y-1"><div><Badge v={c.verdict} /> {c.verdict_reason}</div><div><b>Weakest step:</b> {c.bottleneck}</div>
            <div className="text-slate-500"><b>Audience:</b> {r.target_audience} · <b>Objective:</b> {r.objective}</div></div>
          <ResponsiveContainer width="100%" height={200}><LineChart data={d.trend}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="week" fontSize={10} /><YAxis yAxisId="a" fontSize={10} /><YAxis yAxisId="b" orientation="right" fontSize={10} /><Tooltip /><Legend />
            <Line yAxisId="b" dataKey="spend" stroke="#f59e0b" name="Spend ₹" dot={false} /><Line yAxisId="a" dataKey="people" stroke="#6366f1" name="New people" dot={false} /><Line yAxisId="a" dataKey="registrations" stroke="#10b981" name="Registrations" dot={false} /></LineChart></ResponsiveContainer>
        </Card>
      </div>); })()}
  </>;
}

function EditCampaign({ r, owners, refresh }: { r: any; owners: any[]; refresh: () => void }) {
  const [f, setF] = useState({ status: r.status, budget_inr: r.budget_inr, owner_name: r.owner_name ?? "", notes: r.notes ?? "" });
  return <div className="space-y-2 text-sm">
    <label className="block">Status <select className="border rounded w-full p-1" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{["active", "paused", "stopped", "planned"].map((s) => <option key={s}>{s}</option>)}</select></label>
    <label className="block">Budget ₹ <input type="number" className="border rounded w-full p-1" value={f.budget_inr} onChange={(e) => setF({ ...f, budget_inr: +e.target.value })} /></label>
    <label className="block">Owner <select className="border rounded w-full p-1" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">—</option>{owners.map((o) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></label>
    <label className="block">Notes <textarea className="border rounded w-full p-1" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
    <button className="bg-indigo-600 text-white rounded px-3 py-1" onClick={async () => { await mutate({ action: "updateCampaign", campaign_id: r.campaign_id, patch: f }); refresh(); }}>Save</button>
  </div>;
}

function NewCampaign({ owners, done }: { owners: any[]; done: () => void }) {
  const [f, setF] = useState({ campaign_name: "", channel: "", target_audience: "", objective: "", owner_name: "", budget_inr: 0, status: "planned" });
  return <div className="grid grid-cols-4 gap-2 mt-3 text-sm">
    {(["campaign_name", "channel", "target_audience", "objective"] as const).map((k) => <input key={k} placeholder={k.replace("_", " ")} className="border rounded p-1" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />)}
    <select className="border rounded p-1" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">owner</option>{owners.map((o) => <option key={o.owner_id}>{o.owner_name}</option>)}</select>
    <input type="number" placeholder="budget" className="border rounded p-1" value={f.budget_inr || ""} onChange={(e) => setF({ ...f, budget_inr: +e.target.value })} />
    <button className="bg-indigo-600 text-white rounded px-3" onClick={async () => { const j = await mutate({ action: "createCampaign", campaign: f }); if (j.ok) done(); }}>Create</button>
  </div>;
}

function Decide({ d, budgets, setBudgets, refresh }: { d: Data; budgets: Record<string, number>; setBudgets: (b: Record<string, number>) => void; refresh: () => void }) {
  const [draft, setDraft] = useState<Record<string, number>>(budgets);
  const now = d.projection.reduce((s: number, x: any) => s + x.attendees, 0);
  const proj = d.projection.reduce((s: number, x: any) => s + x.projected_attendees, 0);
  const spendNow = d.projection.reduce((s: number, x: any) => s + x.spend, 0);
  const spendNew = d.projection.reduce((s: number, x: any) => s + x.new_budget, 0);
  const groups = useMemo(() => ({ scale: d.campaigns.filter((c: any) => c.verdict === "scale"), fix: d.campaigns.filter((c: any) => c.verdict === "fix"), stop: d.campaigns.filter((c: any) => c.verdict === "stop"), watch: d.campaigns.filter((c: any) => c.verdict === "watch") }), [d]);
  return <>
    <div className="grid grid-cols-4 gap-4">{(["scale", "fix", "stop", "watch"] as const).map((k) => (
      <Card key={k} title={{ scale: "Scale up ✅", fix: "Fix 🔧", stop: "Stop / rework ⛔", watch: "Keep watching 👀" }[k]}>
        {groups[k].length ? groups[k].map((c: any) => <div key={c.campaign_id} className="text-sm mb-2"><b>{c.campaign_name}</b><div className="text-xs text-slate-500">{c.verdict_reason}</div>
          <button className="text-xs text-indigo-600 underline" onClick={async () => { await mutate({ action: "createTask", task: { title: `${k === "scale" ? "Scale" : k === "fix" ? "Fix" : k === "stop" ? "Pause/rework" : "Monitor"} ${c.campaign_name}`, campaign_id: c.campaign_id, owner_name: c.owner_name, priority: k === "watch" ? "low" : "high", reason: c.verdict_reason } }); refresh(); }}>+ make task</button></div>) : <div className="text-xs text-slate-400">None</div>}
      </Card>))}</div>
    <Card title="What-if budget planner">
      <p className="text-xs text-slate-500 mb-3">Type a new total spend for any campaign. <b>Assumption (not evidence):</b> each campaign keeps its past cost per attendee, but every doubling of spend is ~30% less efficient (audiences get tired). Ignores venue capacity.</p>
      <table className="w-full text-sm"><thead className="text-xs text-slate-500 text-left border-b"><tr><th>Campaign</th><th>Spent</th><th>Attendees</th><th>New spend ₹</th><th>Projected attendees</th><th>Change</th></tr></thead>
        <tbody>{d.projection.map((p: any) => <tr key={p.campaign_id} className="border-b"><td className="py-1">{p.campaign_name}</td><td>{inr(p.spend)}</td><td>{fmt(p.attendees)}</td>
          <td><input type="number" className="border rounded p-1 w-28" value={draft[p.campaign_id] ?? p.spend} onChange={(e) => setDraft({ ...draft, [p.campaign_id]: +e.target.value })} /></td>
          <td>{fmt(p.projected_attendees)}</td><td className={p.projected_attendees - p.attendees >= 0 ? "text-green-700" : "text-red-700"}>{p.projected_attendees - p.attendees >= 0 ? "+" : ""}{p.projected_attendees - p.attendees}</td></tr>)}</tbody>
        <tfoot className="font-semibold"><tr><td className="py-2">Total</td><td>{inr(spendNow)}</td><td>{fmt(now)}</td><td>{inr(spendNew)}</td><td>{fmt(proj)}</td><td>{proj - now >= 0 ? "+" : ""}{proj - now}</td></tr></tfoot></table>
      <div className="flex gap-2 mt-3"><button className="bg-indigo-600 text-white rounded px-3 py-1 text-sm" onClick={() => setBudgets(draft)}>Calculate</button>
        <button className="border rounded px-3 py-1 text-sm" onClick={() => { setDraft({}); setBudgets({}); }}>Clear</button></div>
    </Card>
  </>;
}

function Tasks({ d, refresh }: { d: Data; refresh: () => void }) {
  const [f, setF] = useState({ title: "", campaign_id: "", owner_name: "", due_date: "", priority: "medium" });
  const name = (id: string) => d.campaignsRaw.find((c: any) => c.campaign_id === id)?.campaign_name ?? "—";
  const today = new Date().toISOString().slice(0, 10);
  return <Card title="Tasks & action items">
    <div className="grid grid-cols-6 gap-2 mb-4 text-sm">
      <input className="border rounded p-1 col-span-2" placeholder="New task…" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <select className="border rounded p-1" value={f.campaign_id} onChange={(e) => setF({ ...f, campaign_id: e.target.value })}><option value="">campaign</option>{d.campaignsRaw.map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select>
      <select className="border rounded p-1" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">owner</option>{d.owners.map((o: any) => <option key={o.owner_id}>{o.owner_name}</option>)}</select>
      <input type="date" className="border rounded p-1" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} />
      <button className="bg-indigo-600 text-white rounded" onClick={async () => { const j = await mutate({ action: "createTask", task: f }); if (j.ok) { setF({ ...f, title: "" }); refresh(); } }}>Add</button>
    </div>
    <table className="w-full text-sm"><thead className="text-xs text-slate-500 text-left border-b"><tr><th>ID</th><th>Task</th><th>Campaign</th><th>Owner</th><th>Due</th><th>Priority</th><th>Status</th><th>Source</th><th></th></tr></thead>
      <tbody>{d.tasks.map((t: any) => <tr key={t.task_id} className="border-b align-top">
        <td className="py-2 text-xs text-slate-400">{t.task_id}</td><td className="pr-2">{t.title}{t.reason && <div className="text-xs text-slate-500">{t.reason}</div>}</td><td>{t.campaign_id ? name(t.campaign_id) : "—"}</td>
        <td><select className="border rounded text-xs" value={t.owner_name} onChange={async (e) => { await mutate({ action: "updateTask", task_id: t.task_id, patch: { owner_name: e.target.value } }); refresh(); }}><option>Unassigned</option>{d.owners.map((o: any) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></td>
        <td className={t.due_date && t.due_date < today && t.status !== "done" ? "text-red-600" : ""}><input type="date" className="text-xs" value={t.due_date} onChange={async (e) => { await mutate({ action: "updateTask", task_id: t.task_id, patch: { due_date: e.target.value } }); refresh(); }} /></td>
        <td><Badge v={t.priority} /></td>
        <td><select className="border rounded text-xs" value={t.status} onChange={async (e) => { await mutate({ action: "updateTask", task_id: t.task_id, patch: { status: e.target.value } }); refresh(); }}>{["todo", "in_progress", "done"].map((s) => <option key={s}>{s}</option>)}</select></td>
        <td><Badge v={t.source} /></td>
        <td><button className="text-xs text-red-600" onClick={async () => { if (confirm("Delete task?")) { await mutate({ action: "deleteTask", task_id: t.task_id }); refresh(); } }}>✕</button></td></tr>)}</tbody></table>
  </Card>;
}

function DataTab({ d, campaign, setCampaign, refresh }: { d: Data; campaign: string; setCampaign: (s: string) => void; refresh: () => void }) {
  const blank = { activity_date: new Date().toISOString().slice(0, 10), impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0 };
  const [row, setRow] = useState<any>(blank);
  const [tg, setTg] = useState<any>({ ...d.target, target_version: "" });
  const cols = ["impressions", "clicks", "reported_reach", "landing_page_sessions", "registration_starts", "marketing_spend_inr"];
  return <>
    <Card title="Targets">
      <div className="grid grid-cols-6 gap-2 text-sm items-end">
        {["identified_external_people_goal", "registration_goal", "unique_external_visitors_goal", "marketing_budget_inr"].map((k) => <label key={k} className="text-xs">{k.replaceAll("_", " ")}<input type="number" className="border rounded p-1 w-full text-sm" value={tg[k]} onChange={(e) => setTg({ ...tg, [k]: +e.target.value })} /></label>)}
        <label className="text-xs">version name<input className="border rounded p-1 w-full text-sm" value={tg.target_version} onChange={(e) => setTg({ ...tg, target_version: e.target.value })} /></label>
        <button className="bg-indigo-600 text-white rounded p-1" onClick={async () => { await mutate({ action: "setTarget", target: tg }); refresh(); }}>Save new target</button>
      </div>
      <div className="text-xs text-slate-500 mt-2">History: {d.targets.map((t: any) => `${t.target_version} (${t.effective_at.slice(0, 10)}): ${t.unique_external_visitors_goal} visitors`).join(" → ")}</div>
    </Card>
    <Card title="Daily campaign data (edit to test — every chart and the AI update)">
      <select className="border rounded p-1 text-sm mb-3" value={campaign} onChange={(e) => setCampaign(e.target.value)}><option value="">Pick a campaign…</option>{d.campaignsRaw.map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select>
      {campaign && <>
        <div className="grid grid-cols-8 gap-2 text-xs items-end mb-3">
          <label>date<input type="date" className="border rounded p-1 w-full" value={row.activity_date} onChange={(e) => setRow({ ...row, activity_date: e.target.value })} /></label>
          {cols.map((k) => <label key={k}>{k.replaceAll("_", " ")}<input type="number" className="border rounded p-1 w-full" value={row[k]} onChange={(e) => setRow({ ...row, [k]: +e.target.value })} /></label>)}
          <button className="bg-indigo-600 text-white rounded p-1" onClick={async () => { await mutate({ action: "upsertDaily", row: { ...row, campaign_id: campaign } }); setRow(blank); refresh(); }}>{row.activity_id ? "Save edit" : "Add day"}</button>
        </div>
        <div className="max-h-96 overflow-y-auto"><table className="w-full text-xs"><thead className="sticky top-0 bg-white text-left border-b"><tr><th>Date</th>{cols.map((c) => <th key={c}>{c.replaceAll("_", " ")}</th>)}<th></th></tr></thead>
          <tbody>{d.daily.map((x: any) => <tr key={x.activity_id} className="border-b hover:bg-slate-50"><td className="py-1">{x.activity_date}</td>{cols.map((c) => <td key={c}>{fmt(x[c])}</td>)}
            <td><button className="text-indigo-600 mr-2" onClick={() => setRow(x)}>edit</button><button className="text-red-600" onClick={async () => { await mutate({ action: "deleteDaily", activity_id: x.activity_id }); refresh(); }}>✕</button></td></tr>)}</tbody></table></div>
      </>}
    </Card>
  </>;
}
