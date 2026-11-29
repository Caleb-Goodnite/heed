import { processEvent } from "@/lib/stripeWebhook";
import { getStripe, planFor } from "@/lib/server/stripe";
import { supabaseAdmin } from "@/lib/server/supabaseAdmin";

export async function POST(req: Request) {
  const stripe = getStripe();
  const admin = supabaseAdmin();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !admin || !secret) return new Response("unconfigured", { status: 503 });

  const raw = await req.text(); // signature is over the exact raw body
  let event;
  try {
    event = stripe.webhooks.constructEvent(raw, req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("bad signature", { status: 400 });
  }
  try {
    const result = await processEvent(event, stripe, admin, planFor);
    return Response.json({ received: true, result });
  } catch (e) {
    console.error("webhook_failed", { type: event.type, id: event.id, reason: (e as Error).message });
    return new Response("retry", { status: 500 });
  }
}
