import { getStripe } from "@/lib/server/stripe";
import { json, supabaseAdmin, userFromRequest } from "@/lib/server/supabaseAdmin";

/** Cancels any Stripe subscription, then deletes the auth user (rows cascade). Notes are on-device and untouched. */
export async function POST(req: Request) {
  const admin = supabaseAdmin();
  if (!admin) return json({ error: "unconfigured" }, 503);
  const user = await userFromRequest(req);
  if (!user) return json({ error: "auth" }, 401);
  const stripe = getStripe();
  const { data } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
  if (stripe && data?.stripe_customer_id) {
    const subs = await stripe.subscriptions.list({ customer: data.stripe_customer_id, status: "all", limit: 20 });
    for (const s of subs.data) if (!["canceled", "incomplete_expired"].includes(s.status)) await stripe.subscriptions.cancel(s.id);
  }
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return json({ error: "failed" }, 500);
  return json({ ok: true });
}
