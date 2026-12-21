import { expect, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import { httpRouter } from "convex/server";
import { api, components, internal } from "../convex/_generated/api";
import { createPolar, polar } from "../convex/billing/client";
import { orderEvents } from "../convex/billing/webhooks";
import { day, env, iso, now, setupSubscriptions, start, subscriber } from "./subscription-fixtures";

setupSubscriptions();
const { checkout, receipt, history } = api.billing.orders;
const page = { paginationOpts: { cursor: null, numItems: 5 } };
const session = { checkoutId: "checkout" };

async function store() {
  process.env.POLAR_TOPUP_SMALL_PRODUCT_ID = "s";
  process.env.TRAME_MONTHLY_USD = "5";
  process.env.TRAME_MONTHLY_STUDIO_USD = "18";
  const http = httpRouter();
  createPolar().registerRoutes(http, { events: orderEvents });
  const fixture = await subscriber({}, http);
  await fixture.t.mutation(components.polar.lib.createProduct, { product: {
    id: "s", createdAt: iso(start), modifiedAt: null, name: "Recharge S", description: null, organizationId: "org",
    isRecurring: false, isArchived: false, recurringInterval: null, medias: [],
    prices: [{ id: "price", createdAt: iso(start), modifiedAt: null, productId: "s", isArchived: false,
      amountType: "fixed", priceCurrency: "eur", priceAmount: 500 }],
  } });
  const pay = spyOn(polar, "createCheckoutSession").mockResolvedValue({ id: session.checkoutId, url: "https://polar.sh/test" });
  async function notify(patch = {}, type = "order.paid", secret = env.POLAR_WEBHOOK_SECRET) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      type, timestamp: iso(now), api_version: "2026-10",
      data: {
        id: "order", checkout_id: session.checkoutId, product_id: "s", customer_id: "cust", subscription_id: null,
        billing_reason: "purchase", status: "paid", paid: true, net_amount: 500, total_amount: 600,
        currency: "eur", refunded_amount: 0, ...patch,
      },
    });
    const signature = createHmac("sha256", secret).update("evt." + timestamp + "." + body).digest("base64");
    return (await fixture.t.fetch("/polar/events", { method: "POST", body, headers: {
      "webhook-id": "evt", "webhook-timestamp": timestamp, "webhook-signature": "v1," + signature,
    } })).status;
  }
  return { ...fixture, pay, notify };
}

test("les recharges sont proposées aux abonnés actifs selon le prix Polar et leur quota mensuel", async () => {
  const { alice, bob, update, usage, pay } = await store();
  expect((await usage()).packs).toEqual([{ size: "small", amount: 500, currency: "eur", percent: 50 }]);
  await expect(bob.action(checkout, { size: "small" })).rejects.toThrow("actif");
  await expect(alice.action(checkout, { size: "medium" })).rejects.toThrow("indisponible");
  expect(pay).not.toHaveBeenCalled();
  await update({ productId: "studio-id", modifiedAt: iso(now + 100) });
  expect((await usage()).packs[0].percent).toBeCloseTo(13.889);
  expect(await alice.action(checkout, { size: "small" })).toBe("https://polar.sh/test");
  expect(pay.mock.calls[0][1]).toMatchObject({
    userId: "alice", productIds: ["s"], origin: env.SITE_URL,
    successUrl: env.SITE_URL + "/settings?section=subscription&recharge={CHECKOUT_ID}",
  });
  expect(await alice.query(receipt, session)).toMatchObject({ paid: false });
  expect((await usage()).topup).toBeUndefined();
  process.env.POLAR_TOPUP_MEDIUM_PRODUCT_ID = "s";
  expect((await usage()).packs).toEqual([]);
});

test("seule une commande signée pour cette session crédite le bon compte, une seule fois", async () => {
  const { t, alice, bob, usage, notify } = await store();
  await alice.action(checkout, { size: "small" });
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await notify({}, "order.paid", "wrong")).toBe(403);
  log.mockRestore();
  for (const patch of [{ checkout_id: "other" }, { customer_id: "bob" }, { product_id: "m" },
    { billing_reason: "subscription_cycle" }, { subscription_id: "sub" }, { paid: false }, { net_amount: 0 }]) {
    expect(await notify(patch)).toBe(202);
  }
  expect((await alice.query(history, page)).page).toHaveLength(0);
  expect((await usage()).available).toBe(100);
  delete process.env.POLAR_TOPUP_SMALL_PRODUCT_ID;
  expect(await notify()).toBe(202);
  expect(await notify()).toBe(202);
  await alice.mutation(internal.billing.orders.remember, {
    checkoutId: "other", customerId: "cust", productId: "s", size: "small",
  });
  await notify({ checkout_id: "other" });
  expect((await t.run(ctx => ctx.db.query("trameTopups").collect())).filter(row => row.paidAt)).toHaveLength(1);
  expect(await alice.query(receipt, session)).toEqual({ size: "small", paid: true, refunded: false });
  expect(await bob.query(receipt, session)).toBeNull();
  expect((await bob.query(history, page)).page).toHaveLength(0);
  expect((await alice.query(history, page)).page[0]).toMatchObject({
    amount: 600, currency: "eur", remaining: 100, paidAt: now, expiresAt: now + 90 * day,
  });
  expect(await usage()).toMatchObject({ remaining: 100, available: 150, topup: { remaining: 100, equivalent: 50 } });
});

test("les remboursements sont cumulatifs même si Polar les livre avant le paiement ou plusieurs fois", async () => {
  const { alice, usage, notify } = await store();
  await alice.action(checkout, { size: "small" });
  const refund = amount => notify({
    refunded_amount: amount, status: amount === 500 ? "refunded" : "partially_refunded",
  }, "order.refunded");
  expect(await refund(250)).toBe(202);
  expect((await usage()).topup).toBeUndefined();
  await notify();
  await refund(250);
  await refund(125);
  expect(await usage()).toMatchObject({ available: 125, topup: { remaining: 50, equivalent: 25 } });
  await refund(500);
  await notify();
  expect((await usage()).topup).toBeUndefined();
  expect((await alice.query(history, page)).page[0]).toMatchObject({ remaining: 0, refund: "full" });
});
