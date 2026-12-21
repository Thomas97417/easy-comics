import { expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { checkQuota, reserve, settle } from "../convex/billing/quota";
import { defaultOptionsByProvider } from "./models";
import { agent, sendArgs } from "./fixtures";
import { day, end, iso, now, setupSubscriptions, subscriber } from "./subscription-fixtures";

setupSubscriptions();

async function add(t, expiresAt, credit = 5_000) {
  return t.run(ctx => ctx.db.insert("trameTopups", {
    ownerId: "alice", customerId: "cust", checkoutId: crypto.randomUUID(), productId: "s", pack: "small",
    orderId: crypto.randomUUID(), credit, spent: 0, expiresAt, paidAt: expiresAt - 90 * day,
    total: 600, net: 500, currency: "eur", refunded: 0,
  }));
}

const steps = internal.agent.steps;
const progress = { step: 0, calls: 1, tokens: 0, partial: "", activity: [], costKnown: true, spent: 0 };
async function chat({ t, alice }) {
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  await t.mutation(steps.take, { id, step: 0 });
  expect(await t.mutation(steps.progress, { id, ...progress })).toBe(true);
  return usageCost => t.mutation(steps.progress, { id, ...progress, usageCost });
}

test("une réservation répartie entre le mois et la recharge restitue exactement le trop-perçu", async () => {
  process.env.TRAME_MONTHLY_USD = "0.003";
  const fixture = await subscriber();
  const { t, usage } = fixture;
  await add(t, end + day);
  const finish = await chat(fixture);
  expect(await usage()).toMatchObject({ remaining: 0, topup: { remaining: 60, first: false } });
  await finish(0.002);
  await finish(0.002);
  expect((await usage()).remaining).toBeCloseTo(100 / 3);
  expect((await usage()).topup.remaining).toBe(100);
  const other = await chat(fixture);
  await other(0.006);
  expect(await usage()).toMatchObject({ remaining: 0, available: 0 });
  expect((await usage()).topup).toBeUndefined();
});

test("l’expiration la plus proche passe en premier et le mois est prioritaire en cas d’égalité", async () => {
  const fixture = await subscriber();
  const { t, usage } = fixture;
  const last = await add(t, end);
  await add(t, now + day);
  expect((await usage()).topup).toMatchObject({ remaining: 100, expiresAt: now + day, first: true, count: 2 });
  const first = await chat(fixture);
  expect(await usage()).toMatchObject({ remaining: 100, topup: { remaining: 50, expiresAt: end, first: false } });
  await first(0.01);
  expect((await usage()).remaining).toBe(97.5);
  expect((await t.run(ctx => ctx.db.get(last))).spent).toBe(0);
  const clock = spyOn(Date, "now").mockReturnValue(now + day);
  expect((await usage()).topup.remaining).toBe(100);
  clock.mockReturnValue(end);
  expect(await usage()).toBeNull();
});

test("une réponse après renouvellement libère la recharge sans modifier le nouveau quota", async () => {
  process.env.TRAME_MONTHLY_USD = "0.003";
  const fixture = await subscriber();
  const { t, usage, update } = fixture;
  await add(t, end + 40 * day);
  const finish = await chat(fixture);
  spyOn(Date, "now").mockReturnValue(end);
  await update({ currentPeriodStart: iso(end), currentPeriodEnd: iso(end + 28 * day), modifiedAt: iso(end) });
  expect(await usage()).toMatchObject({ remaining: 100, topup: { remaining: 60 } });
  const next = await chat(fixture);
  expect(await usage()).toMatchObject({ remaining: 0, topup: { remaining: 20 } });
  await finish(0);
  expect(await usage()).toMatchObject({ remaining: 0, topup: { remaining: 60 } });
  await next(0);
  expect(await usage()).toMatchObject({ remaining: 100, topup: { remaining: 100 } });
});

test("un lot d’images peut puiser dans plusieurs recharges, sans déverrouiller Studio", async () => {
  process.env.TRAME_MONTHLY_USD = "0.01";
  const { t, usage, alice } = await subscriber();
  await add(t, now - 1, 200_000);
  await add(t, now + day, 2_000);
  await add(t, end + day, 24_000);
  const check = (count, model = "trame/seedream") => t.run(ctx => checkQuota(ctx, "alice", "images", model, undefined, count));
  await expect(check(3)).rejects.toThrow("insuffisant");
  await expect(check(1, "trame/sunburst")).rejects.toThrow("Studio");
  await check(2);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await t.run(async ctx => reserve(ctx, await ctx.db.get(id), "images"));
  expect(await usage()).toMatchObject({ remaining: 0, available: 180, usage: { chat: 0, images: 100 } });
  await t.run(async ctx => settle(ctx, await ctx.db.get(id), 0.036));
  expect((await usage()).available).toBe(0);
  await expect(check(1)).rejects.toThrow("insuffisant");
});

test("un changement d’offre préserve la recharge et un défaut de paiement suspend son utilisation", async () => {
  process.env.TRAME_MONTHLY_USD = "5";
  process.env.TRAME_MONTHLY_STUDIO_USD = "18";
  const { t, alice, update, usage } = await subscriber();
  await add(t, now + day, 2_500_000);
  expect((await usage()).topup.equivalent).toBe(50);
  await update({ productId: "studio-id", modifiedAt: iso(now + 100) });
  expect((await usage()).topup.equivalent).toBeCloseTo(13.889);
  await update({ status: "unpaid", modifiedAt: iso(now + 200) });
  expect(await usage()).toBeNull();
  await expect(alice.mutation(agent.turns.send, {
    ...sendArgs, conversationKey: crypto.randomUUID(), initialSettings: defaultOptionsByProvider.trame,
  })).rejects.toThrow("Abonnement");
  await update({ modifiedAt: iso(now + 300) });
  expect((await usage()).topup.equivalent).toBe(50);
  spyOn(Date, "now").mockReturnValue(now + day);
  expect((await usage()).topup).toBeUndefined();
});

test("deux conversations ne peuvent pas dépenser la même recharge", async () => {
  process.env.TRAME_MONTHLY_USD = "0.005";
  const fixture = await subscriber();
  const { t, alice, usage } = fixture;
  await chat(fixture);
  await add(t, end + day);
  const a = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  const b = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  for (const id of [a, b]) await t.mutation(steps.take, { id, step: 0 });
  expect(await t.mutation(steps.progress, { ...progress, id: a })).toBe(true);
  expect(await t.mutation(steps.progress, { ...progress, id: b })).toBe(false);
  expect((await usage()).available).toBe(0);
  await t.mutation(steps.progress, { ...progress, id: a, usageCost: 0 });
  expect(await usage()).toMatchObject({ remaining: 0, topup: { remaining: 100 } });
});

test("une recharge remboursée en cours de génération ne réapparaît pas à la libération de la réservation", async () => {
  const fixture = await subscriber();
  const { t, usage } = fixture;
  const id = await add(t, now + day, 10_000);
  const finish = await chat(fixture);
  expect((await usage()).topup.remaining).toBe(50);
  await t.run(ctx => ctx.db.patch(id, { refunded: 500 }));
  await finish(0);
  expect((await usage()).topup).toBeUndefined();
  expect((await usage()).remaining).toBe(100);
});
