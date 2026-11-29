# heed

A quiet sermon-notes PWA that looks like an open notebook. Notes live on the device (IndexedDB). A server is only used for AI summaries, Bible text and payments.

Next.js (App Router) · TypeScript · Dexie · Supabase (auth + quota) · OpenRouter · Stripe.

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
| `NEXT_PUBLIC_SITE_URL` | Stripe redirects, magic links |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `..._ANON_KEY`) | Sign-in (public by design) |
| `SUPABASE_SERVICE_ROLE_KEY` | Quota + webhooks. **Server only.** |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_FALLBACK_MODEL` | AI summaries. Defaults: `anthropic/claude-haiku-5.5`, `openai/gpt-6-luna` |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_MONTHLY`, `STRIPE_PRICE_YEARLY` | Subscriptions |
| `FREE_SUMMARIES_PER_WEEK` (1), `PAID_SUMMARIES_PER_MONTH` (200) | Quota |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Shown on the privacy page |

## Supabase

1. Create a project. In **Authentication → Email**, keep the Magic Link template and add `{{ .Token }}` to it so people can type a code instead of opening the link (important for installed iOS PWAs). Add `http://localhost:3000/app` and your production `/app` URL under **URL Configuration → Redirect URLs**.
2. Apply `supabase/migrations/0001_init.sql` (SQL editor, or `supabase db push`).
3. Tables: `profiles`, `subscriptions`, `overview_usage`, `stripe_events`. RLS is on for all; users can only `select` their own rows; `stripe_events` has no policies. All writes use the service role on the server. Quota is `consume_summary()` (advisory-locked, atomic) and `refund_summary()`, executable by `service_role` only.
4. Supabase's built-in email sender is heavily rate-limited. Add your own SMTP provider before launch.

## Stripe (test mode, Stripe CLI)

1. Create two recurring Prices ($3/month, $24/year); put their IDs in `STRIPE_PRICE_MONTHLY` / `STRIPE_PRICE_YEARLY`.
2. Enable the Customer Portal in the Stripe dashboard (Settings → Billing → Customer portal).
3. Forward webhooks locally:
   ```bash
   stripe listen --forward-to localhost:3000/api/stripe/webhook   # prints whsec_… → STRIPE_WEBHOOK_SECRET
   stripe trigger checkout.session.completed
   ```
4. In production add an endpoint for `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.

The webhook verifies the signature on the raw body, skips event IDs it has stored, re-reads the subscription from Stripe (so out-of-order events can't leave stale state), and records the event ID only after success. Stripe Tax is **off**; enabling it is one line in `app/api/stripe/checkout/route.ts`.

## Deploy to Vercel

1. Import the repo, add every env var above, set `NEXT_PUBLIC_SITE_URL` to the production URL.
2. Add the production webhook endpoint in Stripe and its signing secret.
3. **Plan before launch:** Vercel's free *Hobby* plan is for non-commercial use only, so a paid app needs Pro. Supabase *free* projects pause after a week of inactivity, so use a paid project for production.

## How it's put together

- `components/Notebook.tsx`: the spread. Native scroll-snap, one spread per snap; only ±2 spreads render, so hundreds of notes stay cheap. The page-turn tilt is a transform-only `requestAnimationFrame` on scroll, off under reduced motion.
- `lib/notes.ts`: Dexie schema, key points, pagination, export/import (Zod-validated, merges by id keeping the newest edit). All note storage goes through here, so cloud sync can be added later without touching UI.
- `components/Editor.tsx`: plain textareas (fast, keyboard-safe). Verse references are detected on typing pauses and shown as tappable links under the field.
- `lib/server/summarize.ts`: OpenRouter call with `provider: { data_collection: "deny", zdr: true }`, `reasoning: { effort: "medium" }`, a capped `lookup_verse` tool loop, Zod-validated JSON, one retry on invalid output, fallback model on provider errors. The model returns references only; the server attaches exact text from the Bible source. Note content is never logged or stored.
- `public/sw.js`: small hand-written service worker (app shell, network-first navigations, cache-first static assets). No dependencies.
- Bible text: `lib/server/bibleText.ts`. KJV comes from public-domain chapters in [wldeh/bible-api](https://github.com/wldeh/bible-api) via jsDelivr (raw GitHub as fallback); `cleanVerse` de-duplicates and strips footnotes. WEB comes from [bible-api.com](https://bible-api.com) because the wldeh WEB files drop the second line of poetry verses (Psalm 23:1 loses "I shall lack nothing"). Neither needs a key; both are free community services with no uptime promise and bible-api.com rate-limits per IP, so server and device caches matter. LSB, NASB and other copyrighted texts need a publisher license first, so they are not included.

## Not built (by design, structure leaves room)

Voice transcription, cloud sync, push reminders.
