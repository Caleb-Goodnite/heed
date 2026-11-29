import { getStripe } from "@/lib/server/stripe";
import { json, supabaseAdmin, userFromRequest } from "@/lib/server/supabaseAdmin";

export async function POST(req: Request) {
  const stripe = getStripe();
  const admin = supabaseAdmin();
  if (!stripe || !admin) return json({ error: "unconfigured" }, 503);
  const user = await userFromRequest(req);
  if (!user) return json({ error: "auth" }, 401);
  const { data } = await admin.from("profiles").select("stripe_customer_id").eq("id", user.id).single();
  if (!data?.stripe_customer_id) return json({ error: "no_customer" }, 404);
  const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const session = await stripe.billingPortal.sessions.create({ customer: data.stripe_customer_id, return_url: `${site}/app?view=settings` });
  return json({ url: session.url });
}
