import type Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

type Plan = (priceId?: string) => "monthly" | "yearly" | null;

/**
 * Idempotent: an event id already in stripe_events is skipped, and the id is recorded only after
 * the work succeeds, so a crash mid-way lets Stripe's retry finish the job. Subscription state is
 * always re-read from Stripe, so out-of-order events can't leave stale data.
 */
export async function processEvent(event: Stripe.Event, stripe: Stripe, admin: SupabaseClient, planFor: Plan) {
  const { data: seen, error: seenErr } = await admin.from("stripe_events").select("id").eq("id", event.id).maybeSingle();
  if (seenErr) throw new Error("db_read");
  if (seen) return "duplicate" as const;

  const obj = event.data.object as unknown as Record<string, unknown>;
  let subId: string | null = null;
  switch (event.type) {
    case "checkout.session.completed":
      subId = (obj.subscription as string) ?? null;
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      subId = obj.id as string;
      break;
    case "invoice.payment_failed": {
      // newer API versions moved this under parent.subscription_details
      const parent = obj.parent as { subscription_details?: { subscription?: string } } | undefined;
      subId = parent?.subscription_details?.subscription ?? (obj.subscription as string) ?? null;
      break;
    }
  }
  if (subId) await syncSubscription(subId, stripe, admin, planFor);

  const { error } = await admin.from("stripe_events").upsert({ id: event.id, type: event.type }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error("db_write");
  return subId ? ("processed" as const) : ("ignored" as const);
}

async function syncSubscription(id: string, stripe: Stripe, admin: SupabaseClient, planFor: Plan) {
  const sub = await stripe.subscriptions.retrieve(id);
  const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  let userId = sub.metadata?.user_id;
  if (!userId) {
    const { data } = await admin.from("profiles").select("id").eq("stripe_customer_id", customer).maybeSingle();
    userId = data?.id;
  }
  if (!userId) throw new Error("unknown_customer"); // 500 so Stripe retries

  const item = sub.items.data[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const periodEnd = item?.current_period_end ?? (sub as unknown as { current_period_end?: number }).current_period_end;
  const { error } = await admin.from("subscriptions").upsert({
    id: sub.id,
    user_id: userId,
    status: sub.status,
    plan: planFor(item?.price.id),
    price_id: item?.price.id ?? null,
    current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: sub.cancel_at_period_end,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error("db_write");
}
