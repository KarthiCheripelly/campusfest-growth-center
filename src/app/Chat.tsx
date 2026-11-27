"use client";
import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Sparkles, X, Send, RotateCcw, Check, ClipboardList, SlidersHorizontal, Database, TrendingUp, Target, HelpCircle } from "lucide-react";
import { mutate } from "@/lib/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Proposal = { id: string; kind: "task" | "campaign"; payload: any; state?: "saved" | "dismissed"; note?: string };
type Turn = { role: "user" | "assistant"; text: string; proposals?: Proposal[]; tools?: string[]; error?: boolean };

const SUGGESTIONS = [
  { icon: Target, text: "Are we on track against the visitor target?" },
  { icon: TrendingUp, text: "Which campaigns should we scale, and which should we stop?" },
  { icon: SlidersHorizontal, text: "What happens if we move ₹30,000 from Paid Social to Campus Ambassadors?" },
  { icon: HelpCircle, text: "Where is the biggest drop-off in the funnel?" },
];
const TOOL_LABEL: Record<string, string> = {
  get_overview: "Festival totals", get_campaigns: "Campaign metrics", get_weekly_trend: "Weekly trend", query_data: "Raw records",
  what_if_budget: "Budget model", list_tasks: "Tasks", calculate: "Calculator", propose_task: "Task draft", propose_campaign_change: "Campaign draft",
};

const md = {
  table: ({ children }: any) => <div className="tbl"><table>{children}</table></div>,
};

export default function Chat({ onDataChanged, campaigns, onClose }: { onDataChanged: () => void; campaigns: any[]; onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<string[]>([]); // confirm/dismiss results, sent with the next question
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [turns, busy]);
  const cname = (id: string) => campaigns.find((c) => c.campaign_id === id)?.campaign_name ?? id;

  async function send(text: string) {
    if (!text.trim() || busy) return;
    setInput(""); setTurns((t) => [...t, { role: "user", text }]); setBusy(true);
    try {
      const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ history, message: [...notes, text].join("\n") }) });
      setNotes([]);
      const j = await r.json();
      if (j.error) setTurns((t) => [...t, { role: "assistant", text: j.error, error: true }]);
      else { setHistory(j.history); setTurns((t) => [...t, { role: "assistant", text: j.reply, proposals: j.proposals, tools: j.toolsUsed }]); }
    } catch { setTurns((t) => [...t, { role: "assistant", text: "Network error — please try again.", error: true }]); }
    setBusy(false);
  }

  async function act(ti: number, p: Proposal, ok: boolean) {
    let note = "Dismissed";
    if (ok) {
      const j = p.kind === "task"
        ? await mutate({ action: "createTask", task: { ...p.payload, source: "ai_copilot" } })
        : await mutate({ action: "updateCampaign", campaign_id: p.payload.campaign_id, patch: Object.fromEntries(Object.entries({ status: p.payload.status, budget_inr: p.payload.budget_inr, notes: `AI-suggested: ${p.payload.reason}` }).filter(([, v]) => v !== undefined)) });
      if (!j.ok) return;
      note = p.kind === "task" ? `Saved as task ${j.task.task_id}` : "Campaign updated";
      onDataChanged();
    }
    setTurns((t) => t.map((x, i) => i !== ti ? x : { ...x, proposals: x.proposals?.map((q) => q.id === p.id ? { ...q, state: ok ? "saved" : "dismissed", note } : q) }));
    setNotes((n) => [...n, `[System note: user ${ok ? "CONFIRMED" : "DISMISSED"} proposal ${p.id}. ${note}.]`]);
  }

  return (
    <aside className="w-[440px] shrink-0 border-l border-slate-200 bg-white flex flex-col">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 grid place-items-center text-white shadow-md shadow-indigo-500/30"><Sparkles size={17} /></div>
        <div className="flex-1"><div className="font-semibold text-[15px] leading-tight">AI Growth Analyst</div>
          <div className="text-[11px] text-slate-500 flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />Reads your live campaign data</div></div>
        {turns.length > 0 && <button title="New conversation" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" onClick={() => { setTurns([]); setHistory([]); setNotes([]); }}><RotateCcw size={16} /></button>}
        <button title="Close" className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600" onClick={onClose}><X size={17} /></button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5 bg-gradient-to-b from-white to-slate-50/60">
        {!turns.length && <div>
          <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 border border-indigo-100 p-4">
            <div className="font-semibold text-indigo-900">Hi! Ask me about your campaigns.</div>
            <p className="text-[13px] text-indigo-900/70 mt-1 leading-relaxed">I answer only from the festival&apos;s live data, show my numbers, and can draft tasks or budget changes for you to approve.</p>
          </div>
          <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mt-5 mb-2">Try asking</div>
          <div className="space-y-2">{SUGGESTIONS.map(({ icon: Icon, text }) => <button key={text} onClick={() => send(text)}
            className="w-full flex items-center gap-3 text-left text-[13px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 hover:border-indigo-300 hover:bg-indigo-50/40 transition">
            <Icon size={15} className="text-indigo-500 shrink-0" />{text}</button>)}</div>
        </div>}

        {turns.map((t, i) => t.role === "user" ? (
          <div key={i} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-indigo-600 text-white px-4 py-2.5 text-[13.5px] leading-relaxed shadow-sm">{t.text}</div></div>
        ) : (
          <div key={i} className="flex gap-3">
            <div className="w-7 h-7 shrink-0 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 grid place-items-center text-white mt-0.5"><Sparkles size={13} /></div>
            <div className="flex-1 min-w-0">
              <div className={`rounded-2xl rounded-tl-md px-4 py-3 border ${t.error ? "bg-rose-50 border-rose-200 text-rose-800 text-[13px]" : "bg-white border-slate-200 shadow-sm"}`}>
                {t.error ? t.text : <div className="md"><ReactMarkdown remarkPlugins={[remarkGfm]} components={md}>{t.text}</ReactMarkdown></div>}
              </div>
              {t.tools?.length ? <div className="flex flex-wrap gap-1.5 mt-2">{[...new Set(t.tools)].map((x) => <span key={x} className="inline-flex items-center gap-1 text-[10.5px] text-slate-500 bg-slate-100 rounded-md px-1.5 py-0.5"><Database size={10} />{TOOL_LABEL[x] ?? x}</span>)}</div> : null}
              {t.proposals?.map((p) => (
                <div key={p.id} className="mt-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3">
                  <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-violet-700">{p.kind === "task" ? <ClipboardList size={13} /> : <SlidersHorizontal size={13} />}{p.kind === "task" ? "Suggested task" : "Suggested campaign change"}</div>
                  {p.kind === "task" ? <>
                    <div className="font-medium text-[13.5px] mt-1.5">{p.payload.title}</div>
                    <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-slate-600 mt-2">
                      <span><span className="text-slate-400">Campaign</span> · {p.payload.campaign_id ? cname(p.payload.campaign_id) : "—"}</span>
                      <span><span className="text-slate-400">Owner</span> · {p.payload.owner_name || "Unassigned"}</span>
                      <span><span className="text-slate-400">Due</span> · {p.payload.due_date || "—"}</span>
                      <span><span className="text-slate-400">Priority</span> · <span className="capitalize">{p.payload.priority}</span></span>
                    </div></>
                    : <div className="text-[13.5px] mt-1.5"><b>{cname(p.payload.campaign_id)}</b>{p.payload.status && <> → status <b>{p.payload.status}</b></>}{p.payload.budget_inr != null && <> → budget <b>₹{Number(p.payload.budget_inr).toLocaleString("en-IN")}</b></>}</div>}
                  <div className="text-[12px] text-slate-500 mt-2 leading-snug"><span className="font-medium text-slate-600">Why: </span>{p.payload.reason}</div>
                  {p.state ? <div className={`mt-2.5 text-[12px] font-medium flex items-center gap-1 ${p.state === "saved" ? "text-emerald-700" : "text-slate-500"}`}>{p.state === "saved" && <Check size={14} />}{p.note}</div> :
                    <div className="flex gap-2 mt-3"><button className="btn btn-primary py-1.5" onClick={() => act(i, p, true)}><Check size={14} />Confirm & save</button><button className="btn btn-ghost py-1.5" onClick={() => act(i, p, false)}>Dismiss</button></div>}
                </div>))}
            </div>
          </div>))}

        {busy && <div className="flex gap-3 items-center">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-violet-500 grid place-items-center text-white"><Sparkles size={13} /></div>
          <div className="rounded-2xl rounded-tl-md bg-white border border-slate-200 px-4 py-3 flex items-center gap-3 shadow-sm"><span className="flex gap-1"><span className="dot" /><span className="dot" /><span className="dot" /></span><span className="text-[12px] text-slate-500">Analysing your data…</span></div>
        </div>}
        <div ref={end} />
      </div>

      <form className="p-4 border-t border-slate-100" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 focus-within:border-indigo-400 focus-within:ring-4 focus-within:ring-indigo-100 transition">
          <textarea rows={1} className="flex-1 resize-none outline-none text-[13.5px] py-1.5 max-h-32" placeholder="Ask about performance, budgets, tasks…" value={input}
            onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }} />
          <button disabled={busy || !input.trim()} className="w-8 h-8 rounded-xl bg-indigo-600 text-white grid place-items-center disabled:opacity-40 hover:bg-indigo-700 transition"><Send size={15} /></button>
        </div>
        <div className="text-[10.5px] text-slate-400 mt-2 text-center">Answers use live data · nothing is saved until you confirm</div>
      </form>
    </aside>
  );
}
