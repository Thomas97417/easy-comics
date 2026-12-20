import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { createHmac } from "node:crypto";
import { api, components, internal } from "../convex/_generated/api";
import { httpRouter } from "convex/server";
import { createPolar, polar } from "../convex/billing/client";
import { week, weeklyBudget } from "../convex/billing/config";
import { defaultOptions, defaultOptionsByProvider } from "./models";
import { agent, draftKey, provider, restoreMocks, routerStream, sendArgs, setup } from "./fixtures";

const env = {
  SITE_URL: "https://trame.example.org",
  POLAR_SERVER: "sandbox",
  POLAR_ORGANIZATION_TOKEN: "test-token",
  POLAR_WEBHOOK_SECRET: "test-secret",
  POLAR_PRO_PRODUCT_ID: "pro-id",
  POLAR_STUDIO_PRODUCT_ID: "studio-id",
  TRAME_OPENROUTER_KEY: "trame-only",
  TRAME_WEEKLY_USD: "0.20",
  TRAME_WEEKLY_CHAT_USD: "0.10",
  TRAME_WEEKLY_IMAGES_USD: "0.20",
};
const saved = Object.fromEntries([...Object.keys(env), "TRAME_WEEKLY_STUDIO_USD"].map((key) => [key, process.env[key]]));
beforeEach(() => {
  Object.assign(process.env, env);
  delete process.env.TRAME_WEEKLY_STUDIO_USD;
});
afterEach(() => {
  restoreMocks();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

const iso = (time) => new Date(time).toISOString();
const now = Date.now();
const start = now - week * 2 - 60_000;
const details = {
  id: "sub", customerId: "cust", productId: "pro-id", checkoutId: null,
  createdAt: iso(start), modifiedAt: iso(start), startedAt: iso(start),
  amount: 1499, currency: "eur", recurringInterval: "month", status: "active",
  currentPeriodStart: iso(start), currentPeriodEnd: iso(now + week * 2),
  cancelAtPeriodEnd: false, endedAt: null, metadata: {},
};

async function subscriber(overrides = {}) {
  const fixture = await setup();
  const { t, alice } = fixture;
  await t.mutation(components.polar.lib.insertCustomer, { userId: "alice", id: "cust" });
  const update = (patch) => t.mutation(components.polar.lib.updateSubscription, {
    subscription: { ...details, modifiedAt: iso(now), ...patch },
  });
  await update(overrides);
  const usage = async () => (await alice.query(agent.keys.connection, {})).billing.subscription;
  return { ...fixture, usage, update };
}

test("les sessions Polar utilisent uniquement le compte connecté et les produits mensuels configurés", async () => {
  const { t, alice } = await setup();
  const product = {
    id: "pro-id", createdAt: iso(start), modifiedAt: null, name: "Pro", description: null, organizationId: "org",
    isRecurring: true, isArchived: false, recurringInterval: "month", medias: [],
    prices: [{ id: "price", createdAt: iso(start), modifiedAt: null, productId: "pro-id", isArchived: false,
      amountType: "fixed", priceCurrency: "eur", priceAmount: 1499 }],
  };
  await t.mutation(components.polar.lib.createProduct, { product });
  const { redirect, offers } = api.billing.polar;
  expect(await alice.query(offers, {})).toEqual({ portal: false, plans: [{ tier: "pro", amount: 1499, currency: "eur" }] });
  const pay = spyOn(polar, "createCheckoutSession").mockResolvedValue({ url: "https://polar.sh/checkout" });
  await expect(t.action(redirect, { destination: "pro" })).rejects.toThrow("Connectez");
  await expect(alice.action(redirect, { destination: "studio" })).rejects.toThrow("indisponible");
  expect(await alice.action(redirect, { destination: "pro" })).toBe("https://polar.sh/checkout");
  expect(pay.mock.calls[0][1]).toMatchObject({
    userId: "alice", productIds: ["pro-id"], origin: env.SITE_URL,
    successUrl: env.SITE_URL + "/settings?section=subscription&checkout=success",
  });
  expect((await alice.query(agent.keys.connection, {})).billing.subscription).toBeNull();
  const portal = spyOn(polar, "createCustomerPortalSession").mockResolvedValue({ url: "https://polar.sh/portal" });
  expect(await alice.action(redirect, { destination: "portal" })).toBe("https://polar.sh/portal");
  expect(portal.mock.calls[0][1].userId).toBe("alice");
});

test("un renouvellement en retard suspend les générations et évite un second abonnement", async () => {
  const { alice, usage, update } = await subscriber({ status: "past_due" });
  expect(await usage()).toBeNull();
  const { redirect, offers } = api.billing.polar;
  expect(await alice.query(offers, {})).toEqual({ portal: true, plans: [], manageOnly: true });
  await expect(alice.action(redirect, { destination: "pro" })).rejects.toThrow("déjà");
  await update({ status: "canceled", endedAt: iso(now), modifiedAt: iso(now + 100) });
  expect((await alice.query(offers, {})).manageOnly).toBeUndefined();
});

test("la signature, les doublons et les événements Polar désordonnés sont traités par le composant", async () => {
  const http = httpRouter();
  createPolar().registerRoutes(http);
  const { t, alice } = await setup(http);
  await t.mutation(components.polar.lib.insertCustomer, { userId: "alice", id: "cust" });
  async function notify(status, modified, secret = env.POLAR_WEBHOOK_SECRET) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const body = JSON.stringify({
      type: "subscription.updated", timestamp: iso(now), api_version: "2026-10",
      data: {
        id: "sub", customer_id: "cust", product_id: "pro-id", checkout_id: null, status,
        created_at: iso(start), modified_at: iso(modified), amount: 1499, currency: "eur", recurring_interval: "month",
        recurring_interval_count: 1, current_period_start: iso(start), current_period_end: iso(now + week),
        started_at: iso(start), ended_at: null, cancel_at_period_end: false, canceled_at: null, ends_at: null,
        metadata: {}, trial_start: null, trial_end: null, discount_id: null, seats: null,
        customer_cancellation_reason: null, customer_cancellation_comment: null,
      },
    });
    const signature = createHmac("sha256", secret).update("evt." + timestamp + "." + body).digest("base64");
    return (await t.fetch("/polar/events", { method: "POST", body, headers: {
      "webhook-id": "evt", "webhook-timestamp": timestamp, "webhook-signature": "v1," + signature,
    } })).status;
  }
  const access = async () => (await alice.query(agent.keys.connection, {})).billing.subscription;
  const log = spyOn(console, "error").mockImplementation(() => {});
  expect(await notify("active", now, "wrong-secret")).toBe(403);
  log.mockRestore();
  expect(await access()).toBeNull();
  expect(await notify("active", now)).toBe(202);
  expect(await notify("active", now)).toBe(202);
  expect((await access()).tier).toBe("pro");
  expect(await notify("canceled", now + 1000)).toBe(202);
  await notify("active", now);
  expect(await access()).toBeNull();
});

test.each(["Pro", "Studio"])("Trame %s utilise Haiku par défaut et conserve les choix enregistrés", async (tier) => {
  const { alice } = await subscriber({ productId: tier === "Pro" ? env.POLAR_PRO_PRODUCT_ID : env.POLAR_STUDIO_PRODUCT_ID });
  const { settings } = await alice.query(agent.studio.get, { draftKey });
  expect(settings.chatModel).toBe("trame/flash-lite");
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...settings, chatModel: "trame/flash" } });
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  expect((await alice.query(agent.studio.get, other)).settings.chatModel).toBe("trame/flash-lite");
  expect((await alice.query(agent.studio.get, { draftKey })).settings.chatModel).toBe("trame/flash");
});

test("les anciens budgets et les dépenses en cours sont réunis sans remise à zéro", async () => {
  delete process.env.TRAME_WEEKLY_USD;
  expect(weeklyBudget("pro")).toBe(300_000);
  expect(weeklyBudget("studio")).toBe(1_200_000);
  const { t, usage } = await subscriber();
  await t.run((ctx) => ctx.db.insert("trameUsage", {
    ownerId: "alice", subscriptionId: "sub", weekStart: start + week * 2, chat: 90_000, images: 150_000,
  }));
  expect(await usage()).toMatchObject({
    remaining: 20, usage: { chat: 30, images: 50 }, chatAvailable: { "trame/flash": true },
    imageRates: { "trame/seedream": 6 },
  });
  process.env.TRAME_WEEKLY_USD = "0";
  expect(weeklyBudget("pro")).toBeUndefined();
  process.env.TRAME_WEEKLY_USD = "0.20";
  expect(weeklyBudget("pro")).toBe(200_000);
  expect(await usage()).toMatchObject({ remaining: 0, chatAvailable: { "trame/flash-lite": false } });
});

test("les budgets explicites de Pro et Studio s’appliquent aux dépenses de la semaine sans les réinitialiser", async () => {
  process.env.TRAME_WEEKLY_USD = "1.25";
  process.env.TRAME_WEEKLY_STUDIO_USD = "4.15";
  expect(weeklyBudget("pro")).toBe(1_250_000);
  expect(weeklyBudget("studio")).toBe(4_150_000);
  const { t, alice, usage, update } = await subscriber();
  const id = await t.run((ctx) => ctx.db.insert("trameUsage", {
    ownerId: "alice", subscriptionId: "sub", weekStart: start + week * 2, chat: 250_000, images: 1_000_000,
  }));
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
  process.env.TRAME_WEEKLY_USD = "1.25";
  expect(weeklyBudget("studio")).toBe(5_000_000);
  for (const value of ["", "0", "-1", "4,15"]) {
    process.env.TRAME_WEEKLY_STUDIO_USD = value;
    expect(weeklyBudget("studio")).toBeUndefined();
    expect(weeklyBudget("pro")).toBe(1_250_000);
  }
});

test("les appels d’outils et les illustrations partagent le quota Trame avec un détail par usage", async () => {
  const { alice, bob, usage, queued, state, update } = await subscriber();
  expect(await usage()).toMatchObject({ remaining: 100, usage: { chat: 0, images: 0 }, resetsAt: start + week * 3 });
  await bob.mutation(agent.studio.configure, { draftKey, settings: defaultOptionsByProvider.trame });
  await expect(bob.mutation(agent.turns.send, sendArgs)).rejects.toThrow("Abonnement");
  await expect(alice.action(api.billing.polar.redirect, { destination: "studio" })).rejects.toThrow("déjà");
  const calls = provider(undefined, undefined, "trame-only");
  globalThis.fetch.mockResolvedValueOnce(routerStream({ role: "assistant", tool_calls: [{
    index: 0, id: "inspect", type: "function", function: { name: "inspectPage", arguments: '{"pageId":"p1","offset":0}' },
  }] }, 0.015));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "approval", imageQuota: 20, spent: 0, calls: 2 });
  expect(await usage()).toMatchObject({ remaining: 87.5, usage: { chat: 12.5, images: 0 } });
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(2);
  expect(await usage()).toMatchObject({ remaining: 47.5, usage: { chat: 12.5, images: 40 } });
  for (const [input, init] of globalThis.fetch.mock.calls) {
    const request = new Request(input instanceof Request ? input.clone() : input, init);
    if (request.url.endsWith("/chat/completions")) {
      expect((await request.json()).model).toBe("anthropic/claude-haiku-5.5");
    }
    if (!request.url.endsWith("/images/jobs")) continue;
    expect(request.headers.get("authorization")).toBe("Bearer trame-only");
    expect((await request.json()).model).toBe("bytedance-seed/seedream-5-0-flash");
  }
  await update({ cancelAtPeriodEnd: true, currentPeriodStart: iso(now) });
  expect(await usage()).toMatchObject({ canceling: true, remaining: 47.5, usage: { chat: 12.5, images: 40 } });
  await update({ productId: "studio-id", modifiedAt: iso(now + 100) });
  expect(await usage()).toMatchObject({ tier: "studio", remaining: 86.875, usage: { chat: 3.125, images: 10 } });
  await update({ status: "past_due", modifiedAt: iso(now + 200) });
  expect(await usage()).toBeNull();
});

test("Trame compte chaque appel de correction une fois et garde les prix internes hors de la trace", async () => {
  const { alice, usage, queued, state } = await subscriber();
  const mock = spyOn(globalThis, "fetch").mockImplementation(async () => {
    const patch = { margin: mock.mock.calls.length === 1 ? 600 : 40 };
    const commands = [{ tool: "updatePage", pageId: "p1", patch }];
    return routerStream({ content: JSON.stringify({ message: "Marges", commands }) }, .015);
  });
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(mock).toHaveBeenCalledTimes(2);
  expect(turn).toMatchObject({ status: "ready", calls: 2, spent: 0, planningUsage: { cost: "included" } });
  expect(turn.operations.at(-1)).toMatchObject({ repair: "model", status: "done", cost: "included" });
  expect(await usage()).toMatchObject({ remaining: 85, usage: { chat: 15, images: 0 } });
});

test("un quota épuisé entre le diagnostic et la correction bloque l’appel suivant", async () => {
  process.env.TRAME_WEEKLY_USD = "0.01";
  const { alice, usage, queued, state } = await subscriber();
  const commands = [{ tool: "updatePage", pageId: "p1", patch: { margin: 600 } }];
  const mock = spyOn(globalThis, "fetch").mockImplementation(async () =>
    routerStream({ content: JSON.stringify({ message: "Marges", commands }) }, .01));
  await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(mock).toHaveBeenCalledTimes(1);
  expect(turn).toMatchObject({ status: "failed", error: expect.stringContaining("Quota Trame"), calls: 1 });
  expect(turn.operations.at(-1)).toMatchObject({ repair: "model", status: "interrupted" });
  expect((await usage()).remaining).toBe(0);
});

test("deux conversations ne peuvent pas dépenser la même réserve et la semaine suivante repart à 100 %", async () => {
  process.env.TRAME_WEEKLY_USD = "0.005";
  const { t, alice, usage, update } = await subscriber();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  const other = await alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() });
  const steps = internal.agent.steps;
  const progress = { step: 0, calls: 1, tokens: 0, partial: "", activity: [], costKnown: true, spent: 0 };
  for (const ticket of [id, other]) await t.mutation(steps.take, { id: ticket, step: 0 });
  expect(await t.mutation(steps.progress, { ...progress, id })).toBe(true);
  expect(await t.mutation(steps.progress, { ...progress, id: other })).toBe(false);
  expect((await usage()).remaining).toBe(0);
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() })).rejects.toThrow("Quota Trame");
  await t.mutation(steps.progress, { ...progress, id, usageCost: 0.0025 });
  await t.mutation(steps.progress, { ...progress, id, usageCost: 0.0025 });
  expect((await usage()).remaining).toBe(50);
  await update({ currentPeriodStart: iso(now), currentPeriodEnd: iso(now + week * 4) });
  expect((await usage()).remaining).toBe(50);
  const clock = spyOn(Date, "now").mockReturnValue(now + week);
  expect(await usage()).toMatchObject({ remaining: 100, usage: { chat: 0, images: 0 }, resetsAt: start + week * 4 });
  clock.mockRestore();
});

test("les images peuvent épuiser le solde de l’assistant dans tous les projets", async () => {
  process.env.TRAME_WEEKLY_USD = "0.09";
  const { alice, usage, queued } = await subscriber();
  provider(undefined, undefined, "trame-only");
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  expect(await usage()).toMatchObject({ remaining: 0, chatAvailable: { "trame/flash-lite": false } });
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, draftKey: crypto.randomUUID() })).rejects.toThrow("Quota Trame");
});

test("le chat réduit le budget du lot et le choix personnel ne prélève rien sur Trame", async () => {
  process.env.TRAME_WEEKLY_USD = "0.08";
  const { alice, state, usage, queued } = await subscriber();
  const calls = provider(undefined, undefined, "trame-only");
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("Quota Trame");
  expect(calls).toHaveLength(0);
  await alice.mutation(agent.turns.approve, { id, changes: [], imageModel: defaultOptions.imageModel });
  while (queued.length) await queued.shift()();
  expect(await usage()).toMatchObject({ remaining: 87.5, usage: { chat: 12.5, images: 0 } });
  expect((await state()).turns[0]).toMatchObject({ status: "ready", spent: 0.08 });
  expect((await state()).turns[0].costs).toEqual({
    chat: "included", images: [{ amount: 0.04, known: true }, { amount: 0.04, known: true }],
  });
  const images = globalThis.fetch.mock.calls.map(([url, init]) => new Request(url, init)).filter((r) => r.url.endsWith("/images/jobs"));
  expect(images.map((r) => r.headers.get("authorization"))).toEqual(["Bearer test-only", "Bearer test-only"]);
});

test("une réponse tardive après annulation ne modifie pas le quota de la nouvelle semaine", async () => {
  const { t, alice, usage } = await subscriber();
  const steps = internal.agent.steps;
  const progress = { step: 0, calls: 1, tokens: 0, partial: "", activity: [], costKnown: true, spent: 0 };
  const startCall = async (requestId) => {
    const id = await alice.mutation(agent.turns.send, { ...sendArgs, requestId });
    await t.mutation(steps.take, { id, step: 0 });
    await t.mutation(steps.progress, { ...progress, id });
    return id;
  };
  const first = await startCall(crypto.randomUUID());
  await alice.mutation(agent.turns.finish, { id: first, applied: false });
  expect((await usage()).remaining).toBe(97.5);
  const clock = spyOn(Date, "now").mockReturnValue(now + week);
  try {
    const second = await startCall(crypto.randomUUID());
    expect(await t.mutation(steps.progress, { ...progress, id: first, usageCost: 0.06 })).toBe(false);
    expect((await usage()).remaining).toBe(97.5);
    await t.mutation(steps.fail, { id: second, step: 0, error: "Délai dépassé" });
    expect((await usage()).remaining).toBe(97.5);
  } finally {
    clock.mockRestore();
  }
});

test("un changement de fournisseur dans un autre onglet ne débite pas le compte personnel", async () => {
  const { alice, queued, usage } = await subscriber();
  const { chatModel, imageModel } = defaultOptionsByProvider.trame;
  await alice.mutation(agent.studio.configure, { draftKey, settings: defaultOptions });
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, expectedModels: { chatModel, imageModel } }))
    .rejects.toThrow("modèles de la conversation ont changé");
  expect(queued).toHaveLength(0);
  expect((await usage()).remaining).toBe(100);
});

test("un refus non facturé libère la réserve et la reprise vérifie à nouveau les droits", async () => {
  const { alice, queued, state, usage, update } = await subscriber();
  provider(undefined, 1, "trame-only");
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect((await state()).turns[0].status).toBe("failed");
  expect((await usage()).usage.images).toBe(0);
  await update({ currentPeriodEnd: iso(now - 1) });
  await expect(alice.mutation(agent.turns.resume, { id })).rejects.toThrow("Abonnement");
  await alice.mutation(agent.turns.resume, { id, model: defaultOptions.imageModel });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("ready");
  expect(turn.operations[0]).toMatchObject({ model: defaultOptions.imageModel, cost: { amount: .04, known: true } });
  const { page } = await alice.query(agent.studio.attempts, { id, image: 1, paginationOpts: { cursor: null, numItems: 5 } });
  expect(page).toMatchObject([{ model: defaultOptionsByProvider.trame.imageModel, operations: [{ cost: "included" }] }]);
});

const advanced = { direct: false, chatModel: "trame/sonnet", imageModel: "trame/sunburst" };

test("Pro ne peut ni sélectionner ni approuver un modèle Studio, même avec OpenRouter connecté", async () => {
  const { alice, usage, queued } = await subscriber();
  const pro = await usage();
  expect(Object.keys(pro.chatAvailable).sort()).toEqual(["trame/flash", "trame/flash-lite"]);
  expect(Object.keys(pro.imageRates).sort()).toEqual(["trame/nano-banana", "trame/seedream"]);
  for (const key of ["imageModel", "chatModel"]) {
    const settings = { ...defaultOptionsByProvider.trame, [key]: advanced[key] };
    await expect(alice.mutation(agent.studio.configure, { draftKey, settings })).rejects.toThrow("Trame Studio");
  }
  const calls = provider(undefined, undefined, "trame-only");
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await expect(alice.mutation(agent.turns.approve, { id, changes: [], imageModel: "trame/nano-banana-3" }))
    .rejects.toThrow("Trame Studio");
  expect(calls).toHaveLength(0);
  expect((await usage()).usage.images).toBe(0);
});

test("la rétrogradation entre la validation et le dessin bloque la dépense Studio et la reprise", async () => {
  const { alice, update, usage, queued, state } = await subscriber({ productId: "studio-id" });
  expect(await usage()).toMatchObject({
    chatAvailable: { "trame/sonnet": true, "trame/hydrogen": true },
    imageRates: { "trame/sunburst": 18.75, "trame/nano-banana-3": 12.5 },
  });
  const calls = provider(undefined, undefined, "trame-only");
  await alice.mutation(agent.studio.configure, { draftKey, settings: advanced });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "approval" });
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await update({ productId: "pro-id", modifiedAt: iso(now + 100) });
  await queued.shift()();
  expect(calls).toHaveLength(0);
  expect((await state()).turns[0]).toMatchObject({ status: "failed", error: expect.stringContaining("Trame Studio") });
  await expect(alice.mutation(agent.turns.resume, { id })).rejects.toThrow("Trame Studio");
  await alice.mutation(agent.turns.resume, { id, model: "openai/gpt-image-2.6-sunburst" });
  while (queued.length) await queued.shift()();
  expect(calls).toHaveLength(2);
  expect((await usage()).usage.images).toBe(0);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  await expect(alice.mutation(agent.turns.send, { ...sendArgs, requestId: crypto.randomUUID() })).rejects.toThrow("Trame Studio");
  await alice.mutation(agent.studio.configure, { draftKey, settings: defaultOptionsByProvider.trame });
});

test("OpenRouter personnel contourne uniquement le quota Trame et utilise la clé de son propriétaire", async () => {
  const { alice, usage, queued, state } = await subscriber();
  const settings = { direct: false, chatModel: "google/gemini-4-hydrogen", imageModel: "google/gemini-nano-banana-3" };
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "ready", settings });
  expect(await usage()).toMatchObject({ remaining: 100, usage: { chat: 0, images: 0 } });
  for (const [input, init] of globalThis.fetch.mock.calls) {
    const request = new Request(input instanceof Request ? input.clone() : input, init);
    if (!request.url.startsWith("https://openrouter.ai/")) {
      expect(request.headers.has("authorization")).toBe(false);
      continue;
    }
    if (request.url.endsWith("/endpoints")) continue;
    expect(request.headers.get("authorization")).toBe("Bearer test-only");
    if (request.method === "GET") continue;
    expect((await request.json()).model).toBe(request.url.endsWith("/images/jobs") ? settings.imageModel : settings.chatModel);
  }
});

test("Studio facture les modèles avancés à Trame et ajuste le quota partagé selon le coût reçu", async () => {
  const { alice, usage, queued, state } = await subscriber({ productId: "studio-id" });
  provider(undefined, undefined, "trame-only");
  await alice.mutation(agent.studio.configure, { draftKey, settings: advanced });
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "ready", spent: 0 });
  expect((await state()).turns[0].costs).toEqual({ chat: "included", images: ["included", "included"] });
  const [turn] = (await state()).turns;
  expect(turn.planningUsage.cost).toBe("included");
  expect(turn.operations.filter(op => op.tool === "illustration").map(op => op.cost)).toEqual(["included", "included"]);
  expect(await usage()).toMatchObject({ remaining: 88.75, usage: { chat: 1.25, images: 10 } });
  const models = [];
  for (const [input, init] of globalThis.fetch.mock.calls) {
    const request = new Request(input instanceof Request ? input.clone() : input, init);
    if (!request.url.startsWith("https://openrouter.ai/")) {
      expect(request.headers.has("authorization")).toBe(false);
      continue;
    }
    if (request.url.endsWith("/endpoints")) continue;
    expect(request.headers.get("authorization")).toBe("Bearer trame-only");
    if (request.method === "POST") models.push((await request.json()).model);
  }
  expect(models).toEqual(["anthropic/claude-sonnet-5.5", "openai/gpt-image-2.6-sunburst", "openai/gpt-image-2.6-sunburst"]);
});
