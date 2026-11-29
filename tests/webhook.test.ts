import Stripe from "stripe";
import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { processEvent } from "@/lib/stripeWebhook";

// Minimal in-memory stand-in for the few supabase-js calls the handler makes.
function fakeAdmin() {
  const tables: Record<string, Record<string, Record<string, unknown>>> = { stripe_events: {}, subscriptions: {}, profiles: { u1: { id: "u1", stripe_customer_id: "cus_1" } } };
  const from = (t: string) => {
    const rows = tables[t];
    let filter: [string, unknown] | null = null;
    const q = {
      select: () => q,
      eq: (k: string, v: unknown) => ((filter = [k, v]), q),
      maybeSingle: async () => ({ data: Object.values(rows).find((r) => filter && r[filter[0]] === filter[1]) ?? null, error: null }),
      upsert: async (row: Record<string, unknown>, opts?: { ignoreDuplicates?: boolean }) => {
        if (!(opts?.ignoreDuplicates && rows[row.id as string])) rows[row.id as string] = row;
        return { error: null };
      },
    };
    return q;
  };
  return { tables, admin: { from } as unknown as SupabaseClient };
}

const stripe = new Stripe("sk_test_dummy");
const SECRET = "whsec_test";
const plan = (p?: string) => (p === "price_y" ? "yearly" : p === "price_m" ? "monthly" : null);
const sub = (over: Partial<Record<string, unknown>> = {}) => ({
  id: "sub_1", customer: "cus_1", status: "active", cancel_at_period_end: false, metadata: {},
  items: { data: [{ price: { id: "price_y" }, current_period_end: 1_900_000_000 }] }, ...over,
});

function signed(type: string, object: Record<string, unknown>, id = "evt_1") {
  const payload = JSON.stringify({ id, object: "event", type, data: { object } });
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  return stripe.webhooks.constructEvent(payload, header, SECRET);
}

describe("stripe webhook", () => {
  it("rejects a bad signature", () => {
    const payload = JSON.stringify({ id: "evt_x", type: "x", data: { object: {} } });
    expect(() => stripe.webhooks.constructEvent(payload, "t=1,v1=bad", SECRET)).toThrow();
  });

  it("checkout.session.completed stores the subscription, mapped to the user by customer id", async () => {
    const { admin, tables } = fakeAdmin();
    vi.spyOn(stripe.subscriptions, "retrieve").mockResolvedValue(sub() as never);
    const r = await processEvent(signed("checkout.session.completed", { id: "cs_1", subscription: "sub_1" }), stripe, admin, plan);
    expect(r).toBe("processed");
    expect(tables.subscriptions.sub_1).toMatchObject({ user_id: "u1", status: "active", plan: "yearly", current_period_end: new Date(1_900_000_000_000).toISOString() });
    expect(tables.stripe_events.evt_1).toBeTruthy();
  });

  it("is idempotent: a replayed event does nothing", async () => {
    const { admin } = fakeAdmin();
    const spy = vi.spyOn(stripe.subscriptions, "retrieve").mockResolvedValue(sub() as never);
    const e = signed("customer.subscription.updated", { id: "sub_1" });
    await processEvent(e, stripe, admin, plan);
    spy.mockClear();
    expect(await processEvent(e, stripe, admin, plan)).toBe("duplicate");
    expect(spy).not.toHaveBeenCalled();
  });

  it("subscription.deleted and invoice.payment_failed re-read state from Stripe", async () => {
    const { admin, tables } = fakeAdmin();
    vi.spyOn(stripe.subscriptions, "retrieve").mockResolvedValueOnce(sub({ status: "canceled" }) as never).mockResolvedValueOnce(sub({ status: "past_due" }) as never);
    await processEvent(signed("customer.subscription.deleted", { id: "sub_1" }, "evt_a"), stripe, admin, plan);
    expect(tables.subscriptions.sub_1.status).toBe("canceled");
    await processEvent(signed("invoice.payment_failed", { id: "in_1", parent: { subscription_details: { subscription: "sub_1" } } }, "evt_b"), stripe, admin, plan);
    expect(tables.subscriptions.sub_1.status).toBe("past_due");
  });

  it("does not record the event when the customer is unknown, so Stripe retries", async () => {
    const { admin, tables } = fakeAdmin();
    vi.spyOn(stripe.subscriptions, "retrieve").mockResolvedValue(sub({ customer: "cus_unknown" }) as never);
    await expect(processEvent(signed("customer.subscription.updated", { id: "sub_1" }, "evt_c"), stripe, admin, plan)).rejects.toThrow("unknown_customer");
    expect(tables.stripe_events.evt_c).toBeUndefined();
  });

  it("ignores unrelated events but records them", async () => {
    const { admin, tables } = fakeAdmin();
    expect(await processEvent(signed("customer.created", { id: "cus_2" }, "evt_d"), stripe, admin, plan)).toBe("ignored");
    expect(tables.stripe_events.evt_d).toBeTruthy();
  });
});
