import { z } from "zod";
import { isTranslation } from "@/lib/bible/translations";
import { json, supabaseAdmin, userFromRequest } from "@/lib/server/supabaseAdmin";
import { isThin, NoteInput, summarize } from "@/lib/server/summarize";

export const maxDuration = 60;

const Body = z.object({ note: NoteInput, translation: z.string(), includePrayers: z.boolean().default(false) });

export async function POST(req: Request) {
  const admin = supabaseAdmin();
  if (!admin || !process.env.OPENROUTER_API_KEY || !process.env.OPENROUTER_MODEL) return json({ error: "unconfigured" }, 503);

  const user = await userFromRequest(req);
  if (!user) return json({ error: "auth" }, 401);

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "bad_request" }, 400);
  const { note, includePrayers } = parsed.data;
  const translation = isTranslation(parsed.data.translation) ? parsed.data.translation : "KJV";
  if (!includePrayers) delete note.prayer; // belt and braces: the client already leaves it out

  if (isThin(note)) return json({ thin: true, reason: "There isn't quite enough here yet. Add a main point or an application, then try again." });

  const free = Number(process.env.FREE_SUMMARIES_PER_WEEK ?? 1);
  const paid = Number(process.env.PAID_SUMMARIES_PER_MONTH ?? 200);
  const { data: rows, error } = await admin.rpc("consume_summary", { p_user: user.id, p_free_limit: free, p_paid_limit: paid });
  if (error) {
    console.error("quota_error", error.code);
    return json({ error: "failed" }, 500);
  }
  const q = rows?.[0] as { ok: boolean; usage_id: number; reason: string; resets_at: string | null };
  if (!q.ok) return json({ error: q.reason, resetsAt: q.resets_at }, 402);

  const refund = () => admin.rpc("refund_summary", { p_usage_id: q.usage_id, p_user: user.id });
  try {
    const out = await summarize(note, translation);
    if (out.thin) {
      await refund();
      return json({ thin: true, reason: out.reason });
    }
    const { thin, ...summary } = out;
    return json({ summary });
  } catch {
    await refund();
    return json({ error: "failed" }, 502);
  }
}
