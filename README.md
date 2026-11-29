# heed

A sermon-notes PWA with a public homepage at `/` and a notebook dashboard at `/app`. Notes live on the device (IndexedDB). Accounts are optional, and AI summaries are free without an account or weekly quota.

Next.js (App Router) · TypeScript · Dexie · Supabase Auth · OpenRouter. Stripe is dormant.

## Run it

```bash
npm install
cp .env.example .env.local     # fill in what you have; every piece degrades gracefully if missing
npm run dev                    # http://localhost:3000
```

Open `/app?seed=1` once in dev for six sample notes. Notes work with **no** env vars at all.

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests: verse parser, notebook pagination, quota SQL (real migration in in-process Postgres), Stripe webhook, AI loop |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run screens` | Playwright screenshots (390x844, 1280x800, light + charcoal) into `screens/`; needs dev server |
| `BASE_URL=http://localhost:3000 npx playwright test` | End-to-end smoke test |
| `npm run icons` | Regenerates `public/*.png` icons |

## Environment (`.env.example`)

| Var | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | OpenRouter attribution |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `..._ANON_KEY`) | Sign-in (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | Account deletion only while Stripe is disabled. **Server only.** |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_FALLBACK_MODEL` | AI summaries. Defaults: `anthropic/claude-haiku-5.5`, `openai/gpt-6-luna` |
| `HEED_ENABLE_STRIPE` | Leave it unset or `false` to keep billing disabled. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Shown on the privacy page |

## Supabase

1. In Supabase, set **Authentication → URL Configuration** to your production Site URL. Allow `http://localhost:3000/app` and your exact production `/app` URL as redirects.
2. In the email templates, keep `{{ .ConfirmationURL }}` for the sign-in link. Add `{{ .Token }}` to the sign-up and magic-link templates if you also want people to enter the code without leaving the app.
3. Configure custom SMTP for public sign-ups. Supabase's built-in sender is for project team addresses only. Basic sign-in and free summaries don't require a service-role key. The initial database migration provides the dormant billing/quota schema; apply it for a fresh project's full setup.

## Deploy to Vercel

Set the public Supabase variables for accounts and the OpenRouter variables for summaries. Use a dedicated OpenRouter key with a credit limit for the public endpoint. The server has a per-instance burst guard but no per-user allowance or shared abuse limiter. Do not set `HEED_ENABLE_STRIPE=true` for this release. The Stripe routes, webhook logic and quota SQL are retained, but no checkout or portal is available in the UI.

## How it's put together

- `components/Notebook.tsx`: native scroll-snap with one page on phones and two at wider widths. Only nearby pages render. Each page tilts with the swipe; reduced motion keeps it flat.
- `lib/notes.ts`: Dexie schema, key points, pagination, export/import (Zod-validated, merges by id keeping the newest edit). All note storage goes through here, so cloud sync can be added later without touching UI.
- `components/Editor.tsx`: an ordered outline of verse/point pairs, section headings and thoughts, plus keywords and an application field. Older notes and backups still load. References are tappable for Bible text.
- `lib/server/summarize.ts`: OpenRouter call with `provider: { data_collection: "deny", zdr: true }`, `reasoning: { effort: "medium" }`, a capped `lookup_verse` tool loop, Zod-validated JSON, one retry on invalid output, fallback model on provider errors. The model returns references only; the server attaches exact text from the Bible source. Note content is never logged or stored.
- `public/sw.js`: small hand-written service worker (app shell, network-first navigations, cache-first static assets). No dependencies.
- Bible text: `lib/server/bibleText.ts`. KJV comes from public-domain chapters in [wldeh/bible-api](https://github.com/wldeh/bible-api) via jsDelivr (raw GitHub as fallback); `cleanVerse` de-duplicates and strips footnotes. WEB comes from [bible-api.com](https://bible-api.com) because the wldeh WEB files drop the second line of poetry verses (Psalm 23:1 loses "I shall lack nothing"). Neither needs a key; both are free community services with no uptime promise and bible-api.com rate-limits per IP, so server and device caches matter. LSB, NASB and other copyrighted texts need a publisher license first, so they are not included.

## Not built (by design, structure leaves room)

Voice transcription, cloud sync, push reminders.
