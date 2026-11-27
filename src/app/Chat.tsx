"use client";
import { useEffect, useRef, useState } from "react";
import { mutate } from "@/lib/client";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Proposal = { id: string; kind: "task" | "campaign"; payload: any; state?: "saved" | "dismissed"; note?: string };
type Turn = { role: "user" | "assistant"; text: string; proposals?: Proposal[]; tools?: string[] };

const SUGGESTIONS = [
  "Are we on track against the visitor target? What's the gap?",
  "Which campaign should we scale and which should we stop? Show the numbers.",
  "Where is the biggest drop-off in the funnel for Paid Social?",
  "If we move ₹30,000 from Paid Social to Campus Ambassadors, what happens?",
  "What was the average age of attendees?",
];

export default function Chat({ onDataChanged, campaigns }: { onDataChanged: () => void; campaigns: any[] }) {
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
      if (j.error) setTurns((t) => [...t, { role: "assistant", text: "⚠️ " + j.error }]);
      else { setHistory(j.history); setTurns((t) => [...t, { role: "assistant", text: j.reply, proposals: j.proposals, tools: j.tools ?? j.toolsUsed }]); }
    } catch { setTurns((t) => [...t, { role: "assistant", text: "⚠️ Network error" }]); }
    setBusy(false);
  }

  async function act(ti: number, p: Proposal, ok: boolean) {
    let note = "Dismissed";
    if (ok) {
      const j = p.kind === "task"
        ? await mutate({ action: "createTask", task: { ...p.payload, source: "ai_copilot" } })
        : await mutate({ action: "updateCampaign", campaign_id: p.payload.campaign_id, patch: Object.fromEntries(Object.entries({ status: p.payload.status, budget_inr: p.payload.budget_inr, notes: `AI-suggested: ${p.payload.reason}` }).filter(([, v]) => v !== undefined)) });
      if (!j.ok) return;
      note = p.kind === "task" ? `Saved as ${j.task.task_id}` : "Campaign updated";
      onDataChanged();
    }
    setTurns((t) => t.map((x, i) => i !== ti ? x : { ...x, proposals: x.proposals?.map((q) => q.id === p.id ? { ...q, state: ok ? "saved" : "dismissed", note } : q) }));
    // Tell the AI what happened so follow-ups stay accurate.
    setNotes((n) => [...n, `[System note: user ${ok ? "CONFIRMED" : "DISMISSED"} proposal ${p.id}. ${note}.]`]);
  }

  return (
    <aside className="w-[420px] border-l bg-white flex flex-col">
      <div className="px-4 py-3 border-b"><div className="font-semibold">🤖 AI Growth Analyst</div><div className="text-xs text-slate-500">Answers from the live saved data. Suggests tasks you can confirm.</div></div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
        {!turns.length && <div className="space-y-2"><div className="text-xs text-slate-500">Try asking:</div>{SUGGESTIONS.map((s) => <button key={s} onClick={() => send(s)} className="block text-left w-full border rounded-lg p-2 hover:bg-slate-50 text-xs">{s}</button>)}</div>}
        {turns.map((t, i) => (
          <div key={i} className={t.role === "user" ? "ml-8 bg-indigo-600 text-white rounded-lg p-2" : "mr-2 bg-slate-100 rounded-lg p-2"}>
            <div className="whitespace-pre-wrap">{t.text}</div>
            {t.tools?.length ? <div className="text-[10px] text-slate-400 mt-1">data used: {[...new Set(t.tools)].join(", ")}</div> : null}
            {t.proposals?.map((p) => (
              <div key={p.id} className="mt-2 bg-white border border-violet-300 rounded p-2 text-xs text-slate-800">
                <div className="font-semibold text-violet-700">{p.kind === "task" ? "Proposed task" : "Proposed campaign change"}</div>
                {p.kind === "task" ? <div><b>{p.payload.title}</b><div>{p.payload.campaign_id ? cname(p.payload.campaign_id) : "No campaign"} · {p.payload.owner_name || "Unassigned"} · due {p.payload.due_date || "—"} · {p.payload.priority}</div></div>
                  : <div><b>{cname(p.payload.campaign_id)}</b>{p.payload.status && <> → status <b>{p.payload.status}</b></>}{p.payload.budget_inr != null && <> → budget <b>₹{Number(p.payload.budget_inr).toLocaleString("en-IN")}</b></>}</div>}
                <div className="text-slate-500 mt-1">Why: {p.payload.reason}</div>
                {p.state ? <div className="mt-1 font-medium">{p.state === "saved" ? "✅ " : "✖ "}{p.note}</div> :
                  <div className="flex gap-2 mt-2"><button className="bg-violet-600 text-white rounded px-2 py-1" onClick={() => act(i, p, true)}>Confirm</button><button className="border rounded px-2 py-1" onClick={() => act(i, p, false)}>Dismiss</button></div>}
              </div>))}
          </div>))}
        {busy && <div className="text-xs text-slate-500">Analysing data…</div>}
        <div ref={end} />
      </div>
      <form className="p-3 border-t flex gap-2" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="flex-1 border rounded px-2 py-1.5 text-sm" placeholder="Ask about performance…" value={input} onChange={(e) => setInput(e.target.value)} />
        <button disabled={busy} className="bg-indigo-600 text-white rounded px-3 text-sm disabled:opacity-50">Send</button>
        {turns.length > 0 && <button type="button" className="text-xs text-slate-500" onClick={() => { setTurns([]); setHistory([]); setNotes([]); }}>Clear</button>}
      </form>
    </aside>
  );
}
