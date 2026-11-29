import { z } from "zod";
import { customerFor, getStripe } from "@/lib/server/stripe";
import { json, supabaseAdmin, userFromRequest } from "@/lib/server/supabaseAdmin";

export async function POST(req: Request) {
  const stripe = getStripe();
  const admin = supabaseAdmin();
  if (!stripe || !admin) return json({ error: "unconfigured" }, 503);
  const user = await userFromRequest(req);
  if (!user) return json({ error: "auth" }, 401);
  const body = z.object({ plan: z.enum(["monthly", "yearly"]) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return json({ error: "bad_request" }, 400);

  const price = body.data.plan === "yearly" ? process.env.STRIPE_PRICE_YEARLY : process.env.STRIPE_PRICE_MONTHLY;
  if (!price) return json({ error: "unconfigured" }, 503);
  const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  try {
    const customer = await customerFor(admin, stripe, user.id, user.email);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer,
      client_reference_id: user.id,
      line_items: [{ price, quantity: 1 }],
      subscription_data: { metadata: { user_id: user.id } },
      // Stripe Tax intentionally off until you decide (automatic_tax: { enabled: true })
      success_url: `${site}/app?view=settings&subscribed=1`,
      cancel_url: `${site}/app`,
    });
    return json({ url: session.url });
  } catch (e) {
    console.error("checkout_failed", (e as { code?: string }).code);
    return json({ error: "failed" }, 502);
  }
}
