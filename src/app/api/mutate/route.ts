import { applyAction, type Action } from "@/lib/actions";
export async function POST(req: Request) {
  try { return Response.json(await applyAction((await req.json()) as Action)); }
  catch (e) { return Response.json({ ok: false, error: (e as Error).message }, { status: 400 }); }
}
