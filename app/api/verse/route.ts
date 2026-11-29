import { parseRef } from "@/lib/bible/parse";
import { isTranslation } from "@/lib/bible/translations";
import { BibleError, fetchVerse } from "@/lib/server/apiBible";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const raw = (url.searchParams.get("ref") || "").slice(0, 80);
  const t = url.searchParams.get("t") || "KJV";
  const ref = parseRef(raw);
  if (!ref || !isTranslation(t)) return Response.json({ error: "bad_request" }, { status: 400 });
  try {
    const verse = await fetchVerse(ref, t);
    // public-domain text, safe to cache at the edge; saves API.Bible quota
    return Response.json(verse, { headers: { "Cache-Control": "public, max-age=86400, s-maxage=2592000" } });
  } catch (e) {
    const code = e instanceof BibleError ? e.code : "upstream";
    const status = code === "unconfigured" ? 503 : code === "not_found" ? 404 : 502;
    return Response.json({ error: code }, { status });
  }
}
