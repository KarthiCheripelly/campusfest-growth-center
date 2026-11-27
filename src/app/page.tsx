"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, AreaChart, Area, Legend, CartesianGrid } from "recharts";
import {
  LayoutDashboard, Megaphone, Scale, ListChecks, Database, RotateCcw, Sparkles, Users, UserPlus, Ticket,
  Wallet, IndianRupee, TrendingUp, TrendingDown, ArrowUpRight, Plus, Trash2, Pencil, Cloud, HardDrive, X, Sun, Moon,
} from "lucide-react";
import Chat from "./Chat";
import { mutate } from "@/lib/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Data = any;
const inr = (n: number | null | undefined) => (n == null ? "—" : "₹" + Math.round(n).toLocaleString("en-IN"));
const fmt = (n: number | null | undefined) => (n == null ? "—" : Math.round(n).toLocaleString("en-IN"));
const NAV = [
  { id: "Overview", icon: LayoutDashboard, sub: "Funnel, targets and trends at a glance" },
  { id: "Campaigns", icon: Megaphone, sub: "Performance and settings for every campaign" },
  { id: "Decide", icon: Scale, sub: "What to scale, fix or stop — and what-if budget planning" },
  { id: "Tasks", icon: ListChecks, sub: "Action items, owners and deadlines" },
  { id: "Data", icon: Database, sub: "Edit targets and daily campaign numbers" },
] as const;
type Tab = (typeof NAV)[number]["id"];
const C = { indigo: "#6366f1", emerald: "#10b981", amber: "#f59e0b", slate: "#94a3b8" };

export default function Home() {
  const [d, setD] = useState<Data>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [campaign, setCampaign] = useState("");
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [chatOpen, setChatOpen] = useState(true);
  const refresh = useCallback(async () => {
    const q = new URLSearchParams(); if (campaign) q.set("campaign", campaign);
    if (Object.keys(budgets).length) q.set("budgets", JSON.stringify(budgets));
    setD(await (await fetch("/api/data?" + q)).json());
  }, [campaign, budgets]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetch on filter change
  useEffect(() => { refresh(); }, [refresh]);

  if (!d) return <div className="h-screen grid place-items-center text-slate-400 text-sm"><div className="flex gap-1.5"><span className="dot" /><span className="dot" /><span className="dot" /></div></div>;
  const page = NAV.find((n) => n.id === tab)!;
  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-52 xl:w-60 shrink-0 bg-[#0b1120] text-[#cbd5e1] dark:bg-[#070b16] flex flex-col">
        <div className="px-5 py-5 flex items-center gap-3 border-b border-white/5">
          <img src="/logo.svg" alt="CampusFest" className="w-9 h-9 rounded-xl shadow-lg shadow-indigo-500/30" />
          <div><div className="text-white font-semibold leading-tight">CampusFest</div><div className="text-[11px] text-[#94a3b8]">Growth Center</div></div>
        </div>
        <nav className="p-3 space-y-1 flex-1">
          <div className="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wider text-[#64748b] font-semibold">Workspace</div>
          {NAV.map(({ id, icon: Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${tab === id ? "bg-white/10 text-white font-medium" : "hover:bg-white/5 hover:text-white"}`}>
              <Icon size={17} className={tab === id ? "text-indigo-400" : ""} />{id}
              {id === "Tasks" && <span className="ml-auto text-[11px] bg-white/10 rounded-full px-2">{d.tasks.filter((t: any) => t.status !== "done").length}</span>}
            </button>))}
        </nav>
        <div className="p-4 border-t border-white/5 space-y-3 text-xs">
          <div className="flex items-center gap-2 text-[#94a3b8]">{d.storageMode === "supabase" ? <Cloud size={14} className="text-emerald-400" /> : <HardDrive size={14} />}
            {d.storageMode === "supabase" ? "Saved to cloud database" : "Saved locally"}</div>
          <button className="flex items-center gap-2 text-[#94a3b8] hover:text-white" onClick={async () => { if (confirm("Reset all data and tasks to the original dataset?")) { await mutate({ action: "reset" }); refresh(); } }}>
            <RotateCcw size={14} />Reset to original data</button>
          <div className="text-[10px] text-[#64748b] leading-relaxed">Built by <a href="https://cheripelly-karthik-portfolio-22.vercel.app" target="_blank" rel="noopener noreferrer" className="text-[#a5b4fc] hover:underline">Cheripelly Karthik ↗</a><br />Challenge A · Attendee growth<br />Data: CampusFest 2025 (fictional)</div>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto">
        <header className="sticky top-0 z-10 topbar backdrop-blur border-b border-slate-200/70 px-8 py-4 flex items-center">
          <div><h1 className="text-xl font-semibold tracking-tight">{page.id}</h1><p className="text-sm text-slate-500">{page.sub}</p></div>
          <div className="ml-auto flex items-center gap-2"><ThemeToggle />{!chatOpen && <button className="btn btn-primary" onClick={() => setChatOpen(true)}><Sparkles size={15} />Ask AI Analyst</button>}</div>
        </header>
        <div className="px-8 py-6 space-y-6 max-w-[1400px]">
          {tab === "Overview" && <Overview d={d} />}
          {tab === "Campaigns" && <Campaigns d={d} campaign={campaign} setCampaign={setCampaign} refresh={refresh} />}
          {tab === "Decide" && <Decide d={d} budgets={budgets} setBudgets={setBudgets} refresh={refresh} />}
          {tab === "Tasks" && <Tasks d={d} refresh={refresh} />}
          {tab === "Data" && <DataTab d={d} campaign={campaign} setCampaign={setCampaign} refresh={refresh} />}
        </div>
      </main>
      {chatOpen && <Chat onDataChanged={refresh} campaigns={d.campaignsRaw} onClose={() => setChatOpen(false)} />}
    </div>
  );
}

/* ---------- building blocks ---------- */
function ThemeToggle() {
  const [dark, setDark] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read theme set by the pre-paint script
  useEffect(() => { setDark(document.documentElement.classList.contains("dark")); }, []);
  const flip = () => { const next = !dark; setDark(next); document.documentElement.classList.toggle("dark", next); localStorage.setItem("theme", next ? "dark" : "light"); };
  return <button onClick={flip} title={dark ? "Switch to light mode" : "Switch to dark mode"} className="btn btn-ghost px-2.5">
    {dark ? <Sun size={16} /> : <Moon size={16} />}<span className="hidden md:inline">{dark ? "Light" : "Dark"}</span></button>;
}

function Card({ title, sub, action, children, className = "", pad = true }: { title?: string; sub?: string; action?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean }) {
  return <section className={`bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,.04)] ${className}`}>
    {title && <div className="flex items-start justify-between px-5 pt-4 pb-3"><div><h2 className="font-semibold text-[15px]">{title}</h2>{sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}</div>{action}</div>}
    <div className={pad ? "px-5 pb-5" : ""}>{children}</div>
  </section>;
}
const BADGE: Record<string, string> = {
  scale: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", fix: "bg-amber-50 text-amber-700 ring-amber-600/20", stop: "bg-rose-50 text-rose-700 ring-rose-600/20", watch: "bg-slate-50 text-slate-600 ring-slate-500/20",
  active: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", paused: "bg-amber-50 text-amber-700 ring-amber-600/20", stopped: "bg-rose-50 text-rose-700 ring-rose-600/20", planned: "bg-sky-50 text-sky-700 ring-sky-600/20",
  high: "bg-rose-50 text-rose-700 ring-rose-600/20", medium: "bg-amber-50 text-amber-700 ring-amber-600/20", low: "bg-slate-50 text-slate-600 ring-slate-500/20",
  todo: "bg-slate-50 text-slate-600 ring-slate-500/20", in_progress: "bg-sky-50 text-sky-700 ring-sky-600/20", done: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  ai_copilot: "bg-violet-50 text-violet-700 ring-violet-600/20", manual: "bg-slate-50 text-slate-600 ring-slate-500/20",
};
const LABEL: Record<string, string> = { ai_copilot: "AI suggested", in_progress: "In progress", todo: "To do" };
const Badge = ({ v }: { v: string }) => <span className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ring-1 ring-inset capitalize ${BADGE[v] ?? BADGE.watch}`}>{LABEL[v] ?? v.replace("_", " ")}</span>;

function Kpi({ icon: Icon, label, value, target, pct, tone = "indigo" }: { icon: any; label: string; value: string; target?: string; pct?: number; tone?: string }) {
  const hit = pct != null && pct >= 100;
  const tones: Record<string, string> = { indigo: "bg-indigo-50 text-indigo-600", emerald: "bg-emerald-50 text-emerald-600", amber: "bg-amber-50 text-amber-600", violet: "bg-violet-50 text-violet-600", sky: "bg-sky-50 text-sky-600" };
  return <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-[0_1px_2px_rgba(15,23,42,.04)] min-w-0">
    <div className="flex items-start justify-between gap-2"><span className="text-[13px] text-slate-500 leading-snug min-w-0">{label}</span><span className={`w-8 h-8 shrink-0 rounded-lg grid place-items-center ${tones[tone]}`}><Icon size={16} /></span></div>
    <div className="text-[clamp(20px,1.9vw,26px)] font-semibold tracking-tight mt-1 whitespace-nowrap overflow-hidden text-ellipsis" title={value}>{value}</div>
    {pct != null && <>
      <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs mt-1"><span className="text-slate-500 whitespace-nowrap">Target {target}</span>
        <span className={`inline-flex items-center gap-0.5 font-medium ${hit ? "text-emerald-600" : "text-amber-600"}`}>{hit ? <TrendingUp size={12} /> : <TrendingDown size={12} />}{pct}%</span></div>
      <div className="h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden"><div className={`h-full rounded-full ${hit ? "bg-emerald-500" : "bg-indigo-500"}`} style={{ width: Math.min(100, pct) + "%" }} /></div>
    </>}
    {target && pct == null && <div className="text-xs text-slate-500 mt-1">{target}</div>}
  </div>;
}
const tip = { contentStyle: { borderRadius: 10, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 4px 12px rgba(0,0,0,.06)" } };

/* ---------- Overview ---------- */
function Overview({ d }: { d: Data }) {
  const t = d.totals;
  const v = Object.fromEntries(d.vsTarget.map((x: any) => [x.metric, x]));
  const icons: Record<string, any> = { "Identified people": Users, Registrations: UserPlus, "Unique visitors": Ticket, "Spend (₹)": Wallet };
  const tones: Record<string, string> = { "Identified people": "sky", Registrations: "violet", "Unique visitors": "indigo", "Spend (₹)": "amber" };
  const visitors = v["Unique visitors"];
  return <>
    <div className={`rounded-2xl p-5 text-white bg-gradient-to-r ${visitors.pct_of_target >= 100 ? "from-emerald-600 to-teal-600" : "from-indigo-600 to-violet-600"} flex items-center justify-between`}>
      <div><div className="text-sm text-white/80">Headline</div>
        <div className="text-lg font-semibold mt-0.5">{fmt(visitors.actual)} unique visitors — {visitors.pct_of_target}% of the {fmt(visitors.target)} target{visitors.gap > 0 ? `, ${fmt(visitors.gap)} short` : ", target reached"}.</div>
        <div className="text-sm text-white/80 mt-1">Biggest leak: {fmt(t.no_shows)} registered people never showed up. Cost per attendee {inr(d.rates.cost_per_attendee)}.</div></div>
      <ArrowUpRight className="opacity-40" size={40} />
    </div>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
      {d.vsTarget.map((x: any) => <Kpi key={x.metric} icon={icons[x.metric]} tone={tones[x.metric]} label={x.metric.replace(" (₹)", "")}
        value={x.metric.includes("₹") ? inr(x.actual) : fmt(x.actual)} target={x.metric.includes("₹") ? inr(x.target) : fmt(x.target)} pct={x.pct_of_target} />)}
      <Kpi icon={IndianRupee} tone="emerald" label="Cost per attendee" value={inr(d.rates.cost_per_attendee)} target={`${d.rates.registration_to_attendee}% of sign-ups attended`} />
    </div>
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6">
      <Card title="Growth funnel" sub="Whole festival · each bar shows how many remain from the step before" className="xl:col-span-2">
        <div className="space-y-3">{d.funnel.map((f: any, i: number) => {
          const prev = i ? d.funnel[i - 1].value : null;
          const w = Math.max(3, (Math.log10(f.value + 1) / Math.log10(d.funnel[0].value + 1)) * 100);
          return <div key={f.stage}>
            <div className="flex justify-between text-[13px] mb-1"><span className="text-slate-600">{f.stage}</span><span className="font-semibold">{fmt(f.value)}{prev ? <span className="text-slate-400 font-normal text-xs ml-2">{((f.value / prev) * 100).toFixed(0)}% kept</span> : null}</span></div>
            <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden"><div className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500" style={{ width: w + "%" }} /></div>
          </div>; })}</div>
        <p className="text-[11px] text-slate-400 mt-4 leading-relaxed">Bars use a log scale. Views and clicks are anonymous counts; from “identified people” onward these are real external people. Attended = unique, admitted and verified. Includes {fmt(t.walk_in_attendees)} walk-ins; {fmt(t.denied_or_pending_scans)} denied/pending scans excluded.</p>
      </Card>
      <Card title="Weekly momentum" sub="New people and registrations per week, all campaigns" className="xl:col-span-3">
        <ResponsiveContainer width="100%" height={290}><AreaChart data={d.trendAll} margin={{ left: -15, right: 5 }}>
          <defs>{[["p", C.indigo], ["r", C.emerald]].map(([id, c]) => <linearGradient key={id} id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={c} stopOpacity={0.25} /><stop offset="100%" stopColor={c} stopOpacity={0} /></linearGradient>)}</defs>
          <CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="week" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(w) => new Date(w).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} /><YAxis fontSize={11} tickLine={false} axisLine={false} /><Tooltip {...tip} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
          <Area isAnimationActive={false} dataKey="people" stroke={C.indigo} fill="url(#p)" strokeWidth={2} name="New people" /><Area isAnimationActive={false} dataKey="registrations" stroke={C.emerald} fill="url(#r)" strokeWidth={2} name="Registrations" /></AreaChart></ResponsiveContainer>
      </Card>
    </div>
    <Card title="Attendees vs cost, by campaign" sub="Tall indigo + short amber = efficient. Short indigo + tall amber = expensive.">
      <ResponsiveContainer width="100%" height={260}><BarChart data={d.campaigns} barGap={4} margin={{ left: -10 }}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="campaign_name" fontSize={10.5} tickLine={false} axisLine={false} interval={0} /><YAxis yAxisId="a" fontSize={11} tickLine={false} axisLine={false} /><YAxis yAxisId="b" orientation="right" fontSize={11} tickLine={false} axisLine={false} /><Tooltip {...tip} cursor={{ fill: "#f8fafc" }} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
        <Bar isAnimationActive={false} yAxisId="a" dataKey="attendees" fill={C.indigo} name="Attendees" radius={[6, 6, 0, 0]} maxBarSize={36} /><Bar isAnimationActive={false} yAxisId="b" dataKey="cost_per_attendee" fill={C.amber} name="₹ per attendee" radius={[6, 6, 0, 0]} maxBarSize={36} /></BarChart></ResponsiveContainer>
    </Card>
    <Card title="Activity log" sub="Every saved change">
      <ul className="divide-y divide-slate-100 text-[13px]">{d.changelog.length ? d.changelog.slice(0, 8).map((c: any, i: number) => <li key={i} className="py-2 flex justify-between gap-4"><span className="text-slate-700">{c.what}</span><span className="text-slate-400 text-xs whitespace-nowrap">{new Date(c.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span></li>) : <li className="py-2 text-slate-400">No edits yet — showing the original dataset.</li>}</ul>
    </Card>
  </>;
}

/* ---------- Campaigns ---------- */
function Campaigns({ d, campaign, setCampaign, refresh }: { d: Data; campaign: string; setCampaign: (s: string) => void; refresh: () => void }) {
  const [adding, setAdding] = useState(false);
  const raw = (id: string) => d.campaignsRaw.find((c: any) => c.campaign_id === id);
  return <>
    <Card title="Campaign scorecard" sub="Click a row to open details and edit settings" pad={false}
      action={<button className="btn btn-primary" onClick={() => setAdding(!adding)}><Plus size={15} />New campaign</button>}>
      {adding && <div className="px-5 pb-4"><NewCampaign owners={d.owners} done={() => { setAdding(false); refresh(); }} /></div>}
      <div className="overflow-x-auto"><table className="table">
        <thead><tr>{["Campaign", "Owner", "Status", "Spent / budget", "People", "Sign-ups", "Attended", "Sign-up rate", "Show-up rate", "₹ / attendee", "Verdict"].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>{d.campaigns.map((c: any) => (
          <tr key={c.campaign_id} className={`cursor-pointer ${campaign === c.campaign_id ? "[&>td]:bg-indigo-50/60" : ""}`} onClick={() => setCampaign(campaign === c.campaign_id ? "" : c.campaign_id)}>
            <td><div className="font-medium">{c.campaign_name}</div><div className="text-[11px] text-slate-400 capitalize">{c.channel.replace("_", " ")}</div></td>
            <td className="text-slate-600">{c.owner_name ?? "—"}</td><td><Badge v={c.status} /></td>
            <td><div>{inr(c.spend)}</div><div className="w-24 h-1 bg-slate-100 rounded-full mt-1"><div className="h-full bg-indigo-400 rounded-full" style={{ width: Math.min(100, c.budget_used) + "%" }} /></div></td>
            <td>{fmt(c.people)}</td><td>{fmt(c.registrations)}</td><td className="font-semibold">{fmt(c.attendees)}</td>
            <td>{c.reg_rate}%</td><td className={c.showup_rate < 60 ? "text-rose-600 font-medium" : ""}>{c.showup_rate}%</td><td className="font-medium">{inr(c.cost_per_attendee)}</td>
            <td><Badge v={c.verdict} /></td></tr>))}</tbody></table></div>
      <p className="text-[11px] text-slate-400 px-5 py-3">Verdict rules: <b>scale</b> if ₹/attendee is ≥20% below average · <b>stop</b> if ≥50% above · <b>fix</b> if ≥15% above or show-up 10 pts below average · otherwise <b>watch</b>.</p>
    </Card>
    {campaign && (() => { const c = d.campaigns.find((x: any) => x.campaign_id === campaign); const r = raw(campaign); if (!c) return null; return (
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card title={`Edit · ${c.campaign_name}`} action={<button className="text-slate-400 hover:text-slate-600" onClick={() => setCampaign("")}><X size={16} /></button>}>
          <EditCampaign key={campaign + r.status + r.budget_inr} r={r} owners={d.owners} refresh={refresh} />
        </Card>
        <Card title="Diagnosis" sub={`${r.target_audience}`} className="xl:col-span-2">
          <div className="grid grid-cols-[repeat(auto-fit,minmax(120px,1fr))] gap-3 mb-4">
            {[["Verdict", <Badge key="v" v={c.verdict} />], ["₹ / attendee", inr(c.cost_per_attendee)], ["Show-up rate", c.showup_rate + "%"]].map(([k, val]) =>
              <div key={k as string} className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] text-slate-500 uppercase tracking-wide">{k}</div><div className="font-semibold mt-1">{val}</div></div>)}
          </div>
          <p className="text-sm text-slate-700">{c.verdict_reason}</p>
          <p className="text-sm text-slate-500 mt-1"><span className="font-medium text-slate-700">Weakest step:</span> {c.bottleneck}</p>
          <ResponsiveContainer width="100%" height={200}><AreaChart data={d.trend} margin={{ left: -15, top: 15 }}><CartesianGrid stroke="#f1f5f9" vertical={false} /><XAxis dataKey="week" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(w) => new Date(w).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} /><YAxis fontSize={11} tickLine={false} axisLine={false} /><Tooltip {...tip} /><Legend iconType="circle" wrapperStyle={{ fontSize: 12 }} />
            <Area isAnimationActive={false} dataKey="people" stroke={C.indigo} fill={C.indigo} fillOpacity={0.1} strokeWidth={2} name="New people" /><Area isAnimationActive={false} dataKey="registrations" stroke={C.emerald} fill={C.emerald} fillOpacity={0.1} strokeWidth={2} name="Registrations" /></AreaChart></ResponsiveContainer>
        </Card>
      </div>); })()}
  </>;
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block"><span className="block text-xs font-medium text-slate-600 mb-1">{label}</span>{children}</label>;

function EditCampaign({ r, owners, refresh }: { r: any; owners: any[]; refresh: () => void }) {
  const [f, setF] = useState({ status: r.status, budget_inr: r.budget_inr, owner_name: r.owner_name ?? "", notes: r.notes ?? "" });
  const [saved, setSaved] = useState(false);
  return <div className="space-y-3">
    <Field label="Status"><select className="input w-full" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{["active", "paused", "stopped", "planned"].map((s) => <option key={s}>{s}</option>)}</select></Field>
    <Field label="Budget (₹)"><input type="number" className="input w-full" value={f.budget_inr} onChange={(e) => setF({ ...f, budget_inr: +e.target.value })} /></Field>
    <Field label="Owner"><select className="input w-full" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">Unassigned</option>{owners.map((o) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></Field>
    <Field label="Notes"><textarea rows={3} className="input w-full" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
    <button className="btn btn-primary w-full" onClick={async () => { const j = await mutate({ action: "updateCampaign", campaign_id: r.campaign_id, patch: f }); if (j.ok) { setSaved(true); refresh(); } }}>{saved ? "Saved ✓" : "Save changes"}</button>
  </div>;
}

function NewCampaign({ owners, done }: { owners: any[]; done: () => void }) {
  const [f, setF] = useState({ campaign_name: "", channel: "", target_audience: "", objective: "", owner_name: "", budget_inr: 0, status: "planned" });
  return <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
    {([["campaign_name", "Campaign name"], ["channel", "Channel"], ["target_audience", "Target audience"], ["objective", "Objective"]] as const).map(([k, l]) => <Field key={k} label={l}><input className="input w-full" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>)}
    <Field label="Owner"><select className="input w-full" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">Unassigned</option>{owners.map((o) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></Field>
    <Field label="Budget (₹)"><input type="number" className="input w-full" value={f.budget_inr || ""} onChange={(e) => setF({ ...f, budget_inr: +e.target.value })} /></Field>
    <div className="flex items-end"><button className="btn btn-primary w-full" onClick={async () => { const j = await mutate({ action: "createCampaign", campaign: f }); if (j.ok) done(); }}>Create campaign</button></div>
  </div>;
}

/* ---------- Decide ---------- */
function Decide({ d, budgets, setBudgets, refresh }: { d: Data; budgets: Record<string, number>; setBudgets: (b: Record<string, number>) => void; refresh: () => void }) {
  const [draft, setDraft] = useState<Record<string, number>>(budgets);
  const sum = (k: string) => d.projection.reduce((s: number, x: any) => s + x[k], 0);
  const now = sum("attendees"), proj = sum("projected_attendees");
  const groups = useMemo(() => Object.fromEntries(["scale", "fix", "stop", "watch"].map((k) => [k, d.campaigns.filter((c: any) => c.verdict === k)])), [d]);
  const meta: Record<string, { t: string; s: string; ring: string; dot: string }> = {
    scale: { t: "Scale up", s: "Cheap and reliable — give them more budget", ring: "border-t-emerald-500", dot: "bg-emerald-500" },
    fix: { t: "Fix", s: "Costly or leaky — improve before spending more", ring: "border-t-amber-500", dot: "bg-amber-500" },
    stop: { t: "Stop or rework", s: "Far too expensive per attendee", ring: "border-t-rose-500", dot: "bg-rose-500" },
    watch: { t: "Keep watching", s: "Around average — no change yet", ring: "border-t-slate-400", dot: "bg-slate-400" },
  };
  return <>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-4">{Object.keys(meta).map((k) => (
      <div key={k} className={`bg-white rounded-2xl border border-slate-200/80 border-t-4 ${meta[k].ring} p-4`}>
        <div className="flex items-center gap-2"><span className={`w-2 h-2 shrink-0 rounded-full ${meta[k].dot}`} /><h3 className="font-semibold whitespace-nowrap">{meta[k].t}</h3><span className="ml-auto text-xs text-slate-400">{groups[k].length}</span></div>
        <p className="text-xs text-slate-500 mt-0.5 mb-3">{meta[k].s}</p>
        <div className="space-y-2">{groups[k].length ? groups[k].map((c: any) => <div key={c.campaign_id} className="rounded-xl bg-slate-50 p-3">
          <div className="flex justify-between items-start gap-2"><span className="text-sm font-medium min-w-0">{c.campaign_name}</span><span className="text-sm font-semibold shrink-0 whitespace-nowrap">{inr(c.cost_per_attendee)}</span></div>
          <p className="text-[11.5px] text-slate-500 mt-1 leading-snug">{c.verdict_reason}</p>
          <button className="link mt-1.5 inline-flex items-center gap-1 whitespace-nowrap" onClick={async () => { await mutate({ action: "createTask", task: { title: `${meta[k].t}: ${c.campaign_name}`, campaign_id: c.campaign_id, owner_name: c.owner_name, priority: k === "watch" ? "low" : "high", due_date: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), reason: c.verdict_reason } }); refresh(); }}><Plus size={12} />Create task</button>
        </div>) : <div className="text-xs text-slate-400 py-2">None right now</div>}</div>
      </div>))}</div>
    <Card title="What-if budget planner" sub="Change any campaign's total spend to see projected attendees" pad={false}
      action={<div className="flex gap-2"><button className="btn btn-ghost" onClick={() => { setDraft({}); setBudgets({}); }}>Clear</button><button className="btn btn-primary" onClick={() => setBudgets(draft)}>Calculate</button></div>}>
      <div className="mx-5 mb-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs px-3 py-2"><b>Model assumption, not evidence:</b> each campaign keeps its past cost per attendee, but every doubling of spend is ~30% less efficient. Venue capacity is not modelled.</div>
      <table className="table"><thead><tr><th>Campaign</th><th>Spent</th><th>Attendees</th><th>New spend (₹)</th><th>Projected</th><th>Change</th></tr></thead>
        <tbody>{d.projection.map((p: any) => { const diff = p.projected_attendees - p.attendees; return <tr key={p.campaign_id}><td className="font-medium">{p.campaign_name}</td><td>{inr(p.spend)}</td><td>{fmt(p.attendees)}</td>
          <td><input type="number" className="input w-32" value={draft[p.campaign_id] ?? p.spend} onChange={(e) => setDraft({ ...draft, [p.campaign_id]: +e.target.value })} /></td>
          <td className="font-semibold">{fmt(p.projected_attendees)}</td><td className={diff > 0 ? "text-emerald-600 font-medium" : diff < 0 ? "text-rose-600 font-medium" : "text-slate-400"}>{diff > 0 ? "+" : ""}{diff}</td></tr>; })}</tbody>
        <tfoot><tr><td>Total</td><td>{inr(sum("spend"))}</td><td>{fmt(now)}</td><td>{inr(sum("new_budget"))}</td><td>{fmt(proj)}</td><td className={proj - now >= 0 ? "text-emerald-600" : "text-rose-600"}>{proj - now >= 0 ? "+" : ""}{proj - now}</td></tr></tfoot></table>
    </Card>
  </>;
}

/* ---------- Tasks ---------- */
function Tasks({ d, refresh }: { d: Data; refresh: () => void }) {
  const [f, setF] = useState({ title: "", campaign_id: "", owner_name: "", due_date: "", priority: "medium" });
  const name = (id: string) => d.campaignsRaw.find((c: any) => c.campaign_id === id)?.campaign_name ?? "—";
  const today = new Date().toISOString().slice(0, 10);
  const counts = ["todo", "in_progress", "done"].map((s) => d.tasks.filter((t: any) => t.status === s).length);
  const upd = async (id: string, patch: object) => { await mutate({ action: "updateTask", task_id: id, patch }); refresh(); };
  return <>
    <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">{[["To do", counts[0], "slate"], ["In progress", counts[1], "sky"], ["Done", counts[2], "emerald"]].map(([l, n]) =>
      <div key={l as string} className="bg-white rounded-2xl border border-slate-200/80 p-4"><div className="text-[13px] text-slate-500">{l}</div><div className="text-2xl font-semibold">{n}</div></div>)}</div>
    <Card title="New task">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 items-end">
        <div className="col-span-full sm:col-span-2"><Field label="Task"><input className="input w-full" placeholder="What needs to happen?" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field></div>
        <Field label="Campaign"><select className="input w-full" value={f.campaign_id} onChange={(e) => setF({ ...f, campaign_id: e.target.value })}><option value="">None</option>{d.campaignsRaw.map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select></Field>
        <Field label="Owner"><select className="input w-full" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })}><option value="">Unassigned</option>{d.owners.map((o: any) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></Field>
        <Field label="Due date"><input type="date" className="input w-full" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
        <button className="btn btn-primary" onClick={async () => { const j = await mutate({ action: "createTask", task: f }); if (j.ok) { setF({ ...f, title: "" }); refresh(); } }}><Plus size={15} />Add task</button>
      </div>
    </Card>
    <Card title="All tasks" pad={false}>
      <table className="table"><thead><tr><th>Task</th><th>Campaign</th><th>Owner</th><th>Due</th><th>Priority</th><th>Status</th><th>Source</th><th></th></tr></thead>
        <tbody>{d.tasks.map((t: any) => <tr key={t.task_id}>
          <td className="max-w-md"><div className={`font-medium ${t.status === "done" ? "line-through text-slate-400" : ""}`}>{t.title}</div>{t.reason && <div className="text-[11.5px] text-slate-500 mt-0.5">{t.reason}</div>}</td>
          <td className="text-slate-600">{t.campaign_id ? name(t.campaign_id) : "—"}</td>
          <td><select className="input py-1" value={t.owner_name} onChange={(e) => upd(t.task_id, { owner_name: e.target.value })}><option>Unassigned</option>{d.owners.map((o: any) => <option key={o.owner_id}>{o.owner_name}</option>)}</select></td>
          <td><input type="date" className={`input py-1 ${t.due_date && t.due_date < today && t.status !== "done" ? "text-rose-600 border-rose-300" : ""}`} value={t.due_date} onChange={(e) => upd(t.task_id, { due_date: e.target.value })} /></td>
          <td><Badge v={t.priority} /></td>
          <td><select className="input py-1" value={t.status} onChange={(e) => upd(t.task_id, { status: e.target.value })}><option value="todo">To do</option><option value="in_progress">In progress</option><option value="done">Done</option></select></td>
          <td><Badge v={t.source} /></td>
          <td><button className="text-slate-400 hover:text-rose-600" title="Delete" onClick={async () => { if (confirm("Delete this task?")) { await mutate({ action: "deleteTask", task_id: t.task_id }); refresh(); } }}><Trash2 size={15} /></button></td></tr>)}</tbody></table>
    </Card>
  </>;
}

/* ---------- Data ---------- */
function DataTab({ d, campaign, setCampaign, refresh }: { d: Data; campaign: string; setCampaign: (s: string) => void; refresh: () => void }) {
  const blank = { activity_date: new Date().toISOString().slice(0, 10), impressions: 0, clicks: 0, reported_reach: 0, landing_page_sessions: 0, registration_starts: 0, marketing_spend_inr: 0 };
  const [row, setRow] = useState<any>(blank);
  const [tg, setTg] = useState<any>({ ...d.target, target_version: "" });
  const cols: [string, string][] = [["impressions", "Impressions"], ["clicks", "Clicks"], ["reported_reach", "Reach"], ["landing_page_sessions", "Sessions"], ["registration_starts", "Reg. starts"], ["marketing_spend_inr", "Spend ₹"]];
  return <>
    <Card title="Targets" sub={`History: ${d.targets.map((t: any) => `${t.target_version} (${t.effective_at.slice(0, 10)}) → ${t.unique_external_visitors_goal} visitors`).join("  ·  ")}`}>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 items-end">
        {[["identified_external_people_goal", "People goal"], ["registration_goal", "Registration goal"], ["unique_external_visitors_goal", "Visitor goal"], ["marketing_budget_inr", "Budget ₹"]].map(([k, l]) => <Field key={k} label={l}><input type="number" className="input w-full" value={tg[k]} onChange={(e) => setTg({ ...tg, [k]: +e.target.value })} /></Field>)}
        <Field label="Version name"><input className="input w-full" placeholder="e.g. Stretch plan" value={tg.target_version} onChange={(e) => setTg({ ...tg, target_version: e.target.value })} /></Field>
        <button className="btn btn-primary" onClick={async () => { await mutate({ action: "setTarget", target: tg }); refresh(); }}>Save new target</button>
      </div>
    </Card>
    <Card title="Daily campaign data" sub="Edit to test — every chart, verdict and the AI analyst update immediately"
      action={<select className="input" value={campaign} onChange={(e) => setCampaign(e.target.value)}><option value="">Choose a campaign…</option>{d.campaignsRaw.map((c: any) => <option key={c.campaign_id} value={c.campaign_id}>{c.campaign_name}</option>)}</select>} pad={false}>
      {!campaign ? <div className="px-5 pb-8 pt-2 text-sm text-slate-400">Pick a campaign to view and edit its daily numbers.</div> : <>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-3 items-end px-5 pb-4">
          <Field label="Date"><input type="date" className="input w-full" value={row.activity_date} onChange={(e) => setRow({ ...row, activity_date: e.target.value })} /></Field>
          {cols.map(([k, l]) => <Field key={k} label={l}><input type="number" className="input w-full" value={row[k]} onChange={(e) => setRow({ ...row, [k]: +e.target.value })} /></Field>)}
          <button className="btn btn-primary" onClick={async () => { await mutate({ action: "upsertDaily", row: { ...row, campaign_id: campaign } }); setRow(blank); refresh(); }}>{row.activity_id ? "Save edit" : <><Plus size={15} />Add day</>}</button>
        </div>
        <div className="max-h-[480px] overflow-y-auto border-t border-slate-100"><table className="table"><thead className="sticky top-0"><tr><th>Date</th>{cols.map(([, l]) => <th key={l}>{l}</th>)}<th></th></tr></thead>
          <tbody>{d.daily.map((x: any) => <tr key={x.activity_id}><td className="font-medium">{x.activity_date}</td>{cols.map(([c]) => <td key={c}>{fmt(x[c])}</td>)}
            <td className="whitespace-nowrap"><button className="text-slate-400 hover:text-indigo-600 mr-3" title="Edit" onClick={() => setRow(x)}><Pencil size={14} /></button><button className="text-slate-400 hover:text-rose-600" title="Delete" onClick={async () => { await mutate({ action: "deleteDaily", activity_id: x.activity_id }); refresh(); }}><Trash2 size={14} /></button></td></tr>)}</tbody></table></div>
      </>}
    </Card>
  </>;
}
