import { z } from "zod";
import { isTranslation } from "@/lib/bible/translations";
import { isThin, NoteInput, summarize } from "@/lib/server/summarize";

export const maxDuration = 60;

const Body = z.object({ note: NoteInput, translation: z.string(), includePrayers: z.boolean().default(false) });
const MAX_BYTES = 128 * 1024;
// shortcut: per-instance burst protection only; use a shared limiter if public traffic grows.
let running = 0;

export async function POST(req: Request) {
  const json = Response.json;
  const url = new URL(req.url);
  const host = req.headers.get("host") ?? url.host;
  const protocol = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? url.protocol.slice(0, -1);
  const site = req.headers.get("sec-fetch-site");
  if ((site && site !== "same-origin") || req.headers.get("origin") !== `${protocol}://${host}`) {
    return json({ error: "origin" }, { status: 403 });
  }
  if (!process.env.OPENROUTER_API_KEY || !process.env.OPENROUTER_MODEL) return json({ error: "unconfigured" }, { status: 503 });
  if (running >= 3) return json({ error: "busy" }, { status: 429, headers: { "Retry-After": "5" } });
  running++;
  try {
    if (Number(req.headers.get("content-length")) > MAX_BYTES) return json({ error: "too_large" }, { status: 413 });
    const raw = await req.text();
    if (new TextEncoder().encode(raw).length > MAX_BYTES) return json({ error: "too_large" }, { status: 413 });
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return json({ error: "bad_request" }, { status: 400 }); }
    const parsed = Body.safeParse(body);
    if (!parsed.success) return json({ error: "bad_request" }, { status: 400 });
    const { note, includePrayers } = parsed.data;
    const translation = isTranslation(parsed.data.translation) ? parsed.data.translation : "KJV";
    if (!includePrayers) delete note.prayer;
    if (isThin(note)) return json({ thin: true, reason: "There isn't quite enough here yet. Add a few key points or an application, then try again." });
    const out = await summarize(note, translation);
    if (out.thin) return json(out);
    const { thin, ...summary } = out;
    return json({ summary });
  } catch {
    return json({ error: "failed" }, { status: 502 });
  } finally {
    running--;
  }
}
