export async function mutate(body: object) {
  const r = await fetch("/api/mutate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json(); if (!j.ok) alert(j.error || "Save failed"); return j;
}
