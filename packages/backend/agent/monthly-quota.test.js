import { expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { monthlyBudget } from "../convex/billing/config";
import { agent, sendArgs } from "./fixtures";
import { defaultOptionsByProvider } from "./models";
import { day, end, iso, now, setupSubscriptions, start, subscriber } from "./subscription-fixtures";

setupSubscriptions();

const steps = internal.agent.steps;
const progress = { step: 0, calls: 1, tokens: 0, partial: "", activity: [], costKnown: true, spent: 0 };
const renewed = { currentPeriodStart: iso(end), currentPeriodEnd: iso(end + 28 * day), modifiedAt: iso(end) };

async function startCall({ t, alice }) {
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  await t.mutation(steps.take, { id, step: 0 });
  expect(await t.mutation(steps.progress, { ...progress, id })).toBe(true);
  return id;
}

test("les budgets mensuels priment sur la conversion des anciens budgets", () => {
  delete process.env.TRAME_MONTHLY_USD;
  expect(monthlyBudget("pro")).toBe(1_200_000);
  expect(monthlyBudget("studio")).toBe(4_800_000);
  process.env.TRAME_WEEKLY_USD = "1.25";
  process.env.TRAME_WEEKLY_STUDIO_USD = "4.15";
  expect(monthlyBudget("pro")).toBe(5_000_000);
  expect(monthlyBudget("studio")).toBe(16_600_000);
  process.env.TRAME_MONTHLY_USD = "0";
  expect(monthlyBudget("pro")).toBeUndefined();
  process.env.TRAME_MONTHLY_USD = "5";
  process.env.TRAME_MONTHLY_STUDIO_USD = "18";
  expect(monthlyBudget("pro")).toBe(5_000_000);
  expect(monthlyBudget("studio")).toBe(18_000_000);
});

test("une réservation hebdomadaire en cours reste comptabilisée après la première écriture mensuelle", async () => {
  const fixture = await subscriber();
  const { t, usage } = fixture;
  const id = await startCall(fixture);
  const weekStart = start + 7 * day;
  await t.run(async (ctx) => {
    const { reservation: { usageId, bucket, amount } } = await ctx.db.get(id);
    await ctx.db.patch(usageId, { periodStart: undefined, weekStart, images: 100_000 });
    await ctx.db.patch(id, { reservation: { usageId, bucket, amount, weekStart } });
  });
  expect((await usage()).remaining).toBe(47.5);
  await startCall(fixture);
  expect((await usage()).remaining).toBe(45);
  await t.mutation(steps.progress, { ...progress, id, usageCost: 0.01 });
  expect(await usage()).toMatchObject({ remaining: 42.5, usage: { chat: 7.5, images: 50 } });
});

test("une ancienne semaine commencée avant le renouvellement ne réduit pas le nouveau quota", async () => {
  const { t, usage } = await subscriber();
  await t.run((ctx) => ctx.db.insert("trameUsage", {
    ownerId: "alice", subscriptionId: "sub", weekStart: start - day, chat: 90_000, images: 150_000,
  }));
  expect(await usage()).toMatchObject({ remaining: 100, usage: { chat: 0, images: 0 } });
});

test("le changement d’offre recalcule le solde sans effacer les dépenses du mois", async () => {
  process.env.TRAME_MONTHLY_USD = "1.25";
  process.env.TRAME_MONTHLY_STUDIO_USD = "4.15";
  expect(monthlyBudget("pro")).toBe(1_250_000);
  expect(monthlyBudget("studio")).toBe(4_150_000);
  const { t, alice, usage, update } = await subscriber();
  const id = await t.run((ctx) => ctx.db.insert("trameUsage", {
    ownerId: "alice", subscriptionId: "sub", periodStart: start, chat: 250_000, images: 1_000_000,
  }));
  expect((await alice.query(agent.keys.connection, {})).billing.studioMultiplier).toBeCloseTo(3.32);
  expect(await usage()).toMatchObject({ remaining: 0, usage: { chat: 20, images: 80 } });
  await update({ productId: "studio-id", modifiedAt: iso(now + 100) });
  const studio = await usage();
  expect(studio.remaining).toBeCloseTo(100 * 2.90 / 4.15);
  expect(studio.chat).toBe(studio.remaining);
  expect(studio.images).toBe(studio.remaining);
  expect(studio.imageRates["trame/sunburst"]).toBeCloseTo(100 * 0.15 / 4.15);
  await t.run((ctx) => ctx.db.patch(id, { images: 3_900_000 }));
  expect((await usage()).remaining).toBe(0);
  await expect(alice.mutation(agent.turns.send, sendArgs)).rejects.toThrow("Quota Trame");
});

test("seule l’absence de budget Studio déclenche le multiplicateur historique", () => {
  process.env.TRAME_MONTHLY_USD = "1.25";
  expect(monthlyBudget("studio")).toBe(5_000_000);
  for (const value of ["", "0", "-1", "4,15"]) {
    process.env.TRAME_MONTHLY_STUDIO_USD = value;
    expect(monthlyBudget("studio")).toBeUndefined();
    expect(monthlyBudget("pro")).toBe(1_250_000);
  }
});

test("deux conversations ne peuvent pas dépenser la même réserve", async () => {
  process.env.TRAME_MONTHLY_USD = "0.005";
  const { t, alice, usage } = await subscriber();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const other = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  for (const ticket of [id, other]) await t.mutation(steps.take, { id: ticket, step: 0 });
  expect(await t.mutation(steps.progress, { ...progress, id })).toBe(true);
  expect(await t.mutation(steps.progress, { ...progress, id: other })).toBe(false);
  expect((await usage()).remaining).toBe(0);
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() })).rejects.toThrow("Quota Trame");
  await t.mutation(steps.progress, { ...progress, id, usageCost: 0.0025 });
  await t.mutation(steps.progress, { ...progress, id, usageCost: 0.0025 });
  expect((await usage()).remaining).toBe(50);
});

test("seul un renouvellement actif réinitialise le quota, sans report ni double crédit", async () => {
  const fixture = await subscriber();
  const { usage, update, alice } = fixture;
  await alice.mutation(agent.studio.configure, { draftKey: sendArgs.draftKey, settings: defaultOptionsByProvider.trame });
  await startCall(fixture);
  const clock = spyOn(Date, "now").mockReturnValue(now + 7 * day);
  expect(await usage()).toMatchObject({ remaining: 97.5, resetsAt: end, expiresAt: end });
  clock.mockReturnValue(end - 1);
  expect((await usage()).remaining).toBe(97.5);
  clock.mockReturnValue(end);
  expect(await usage()).toBeNull();
  await update({ ...renewed, status: "past_due" });
  expect(await usage()).toBeNull();
  await expect(alice.mutation(agent.turns.send, sendArgs)).rejects.toThrow("Abonnement");
  await update(renewed);
  expect(await usage()).toMatchObject({
    remaining: 100, usage: { chat: 0, images: 0 }, resetsAt: end + 28 * day, expiresAt: end + 28 * day,
  });
  await startCall(fixture);
  await update(renewed);
  expect((await usage()).remaining).toBe(97.5);
  await update({ ...renewed, currentPeriodEnd: iso(end + 29 * day) });
  expect(await usage()).toMatchObject({ remaining: 97.5, resetsAt: end + 29 * day });
});

test("une période invalide ou future ne donne aucun droit anticipé", async () => {
  const { usage, update } = await subscriber({ currentPeriodStart: "invalid" });
  expect(await usage()).toBeNull();
  await update(renewed);
  expect(await usage()).toBeNull();
});

test("une fin d’accès anticipée coupe les appels sans recréditer le solde", async () => {
  const fixture = await subscriber();
  const { usage, update } = fixture;
  await startCall(fixture);
  const expiresAt = now + day;
  await update({ endsAt: iso(expiresAt) });
  expect(await usage()).toMatchObject({ remaining: 97.5, canceling: true, expiresAt, resetsAt: end });
  spyOn(Date, "now").mockReturnValue(expiresAt);
  expect(await usage()).toBeNull();
});

test("une réponse tardive après annulation ne modifie pas le quota du nouveau mois", async () => {
  const fixture = await subscriber();
  const { t, alice, usage, update } = fixture;
  const first = await startCall(fixture);
  await alice.mutation(agent.turns.finish, { id: first, applied: false });
  expect((await usage()).remaining).toBe(97.5);
  spyOn(Date, "now").mockReturnValue(end);
  await update(renewed);
  const second = await startCall(fixture);
  expect(await t.mutation(steps.progress, { ...progress, id: first, usageCost: 0.06 })).toBe(false);
  expect((await usage()).remaining).toBe(97.5);
  await t.mutation(steps.fail, { id: second, step: 0, error: "Délai dépassé" });
  expect((await usage()).remaining).toBe(97.5);
});
