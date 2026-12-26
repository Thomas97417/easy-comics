import { afterEach, expect, test } from "bun:test";
import { api } from "../convex/_generated/api";
import { agent, provider, requestsTo, restoreMocks, routerText, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

test("les extraits désactivés dans un fil sont écartés même si le client en transmet", async () => {
  const { alice, state, t } = await setup();
  const { settings, supportsStoryPlanSettings } = await state();
  expect(supportsStoryPlanSettings).toBe(true);
  const { draftKey } = sendArgs;
  const context = JSON.stringify({ ...JSON.parse(sendArgs.context), storyPlan: { chapter: "La fin secrète" } });
  const scope = { draftKey, conversationKey: crypto.randomUUID() };
  const id = await alice.mutation(agent.turns.send, {
    ...scope, ...sendArgs, context, initialSettings: { ...settings, includeStoryPlan: false },
  });
  expect(JSON.parse((await t.run(ctx => ctx.db.get(id))).context).storyPlan).toBeUndefined();
  expect((await alice.query(agent.studio.get, scope)).settings.includeStoryPlan).toBe(false);
  expect((await state()).settings.includeStoryPlan).not.toBe(false);
  await alice.mutation(agent.studio.configure, { ...scope, settings: { ...settings, includeStoryPlan: true } });
  expect((await alice.query(agent.studio.get, scope)).settings.includeStoryPlan).toBe(true);
});

test("la carte privée d’une série protège le propriétaire, les liens et les éditions concurrentes", async () => {
  const { alice, bob } = await setup();
  const seriesId = (await alice.mutation(api.comicSeries.create, { title: "L’écluse", description: "", notes: "Univers." }))._id;
  const get = user => user.query(api.comicSeries.getMine, { seriesId });
  const save = (user, revision, value) => user.mutation(api.comicSeries.saveStoryPlan, {
    seriesId, revision, data: JSON.stringify(value),
  });
  const plan = {
    summary: "Le fleuve disparaît.",
    threads: [{ id: "p", name: "Quête", color: "coral" }],
    beats: [{ id: "a", type: "Scène", thread: "p", title: "Fuite", body: "", character: "Lou", chapter: 2, x: 10, y: 30 }],
    links: [],
  };
  expect((await get(alice)).plotRevision).toBe(0);
  expect(await save(alice, 0, plan)).toBe(1);
  expect(await get(alice)).toMatchObject({ plot: plan, plotRevision: 1, notes: "Univers." });
  expect(await get(bob)).toBeNull();
  await expect(save(bob, 1, plan)).rejects.toThrow("introuvable");
  await expect(save(alice, 0, { ...plan, summary: "Autre" })).rejects.toThrow("autre chapitre");
  await expect(save(alice, 1, { ...plan, links: [{ from: "a", to: "b", relation: "Puis" }] })).rejects.toThrow("les fils");
  expect((await get(alice)).plot).toEqual(plan);
  const resized = { ...plan, beats: [{ ...plan.beats[0], width: 415, height: 190 }] };
  expect(await save(alice, 1, resized)).toBe(2);
  expect((await get(alice)).plot).toEqual(resized);
  const body = { type: "doc", content: [{ type: "paragraph", content: [
    { type: "text", text: "La crue", marks: [{ type: "bold" }] },
  ] }] };
  const formatted = { ...resized, beats: [{ ...resized.beats[0], body }] };
  expect(await save(alice, 2, formatted)).toBe(3);
  expect((await get(alice)).plot).toEqual(formatted);
});

test("l’agent reçoit les extraits choisis dans le contexte de planification et séparés du message", async () => {
  const { alice, queued, state } = await setup();
  provider({ message: "Fais revenir le marin.", commands: [] });
  const storyPlan = { series: "Marée basse", chapter: "L’écluse", pages: "Lou — Je pars." };
  expect((await state()).supportsStoryPlan).toBe(true);
  await alice.mutation(agent.turns.send, { ...sendArgs, text: "Que devrait faire Lou ?",
    context: JSON.stringify({ ...JSON.parse(sendArgs.context), storyPlan }),
  });
  await queued.shift()();
  const [request] = await requestsTo("/chat/completions");
  const input = JSON.parse(routerText(request.messages[1]));
  expect(input.readProject.storyPlan).toEqual(storyPlan);
  expect(input.request).toBe("Que devrait faire Lou ?");
  expect(routerText(request.messages[0])).toContain("readProject.storyPlan");
});
