import "server-only";
import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";

let stripe: Stripe | null = null;
export function getStripe(): Stripe | null {
  if (process.env.HEED_ENABLE_STRIPE !== "true") return null;
  const key = process.env.STRIPE_SECRET_KEY;
  return key ? (stripe ??= new Stripe(key)) : null;
}

export function planFor(priceId: string | undefined) {
  if (priceId && priceId === process.env.STRIPE_PRICE_YEARLY) return "yearly";
  if (priceId && priceId === process.env.STRIPE_PRICE_MONTHLY) return "monthly";
  return null;
}

/** Returns the user's Stripe customer id, creating one on first checkout. */
export async function customerFor(admin: SupabaseClient, s: Stripe, userId: string, email?: string) {
  const { data } = await admin.from("profiles").select("stripe_customer_id").eq("id", userId).single();
  if (data?.stripe_customer_id) return data.stripe_customer_id as string;
  const c = await s.customers.create({ email, metadata: { user_id: userId } });
  await admin.from("profiles").upsert({ id: userId, stripe_customer_id: c.id });
  return c.id;
}
