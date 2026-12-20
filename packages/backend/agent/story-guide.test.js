import { seedFile } from "../testing/objects";
import { afterEach, expect, test } from "bun:test";
import { maxStoryGuideLength, maxVisualCards, storyGuideName } from "./cards";
import { defaultOptions } from "./commands";
import { agent, draftKey, provider, requestsTo, restoreMocks, routerText, sendArgs, setup } from "./fixtures";

afterEach(restoreMocks);

const story = {
  draftKey, kind: "story", name: storyGuideName,
  description: "Chaque mensonge efface un souvenir. À la fin, Iris découvrira que son frère a choisi de disparaître.",
};
const style = { draftKey, kind: "style", name: "Encre", description: "Aplats noirs" };

test("une fiche Histoire et univers par projet, en plus des huit fiches visuelles", async () => {
  const { t, alice, bob, state } = await setup();
  const save = (data) => alice.mutation(agent.studio.saveCard, data);
  for (let i = 0; i < maxVisualCards; i++) await save({ ...style, name: "Encre " + i });
  for (const description of ["  ", "x".repeat(maxStoryGuideLength + 1)]) {
    await expect(save({ ...story, description })).rejects.toThrow("caractères");
  }
  const image = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["image"])),
  }));
  await expect(save({ ...story, image })).rejects.toThrow("uniquement du texte");
  await save(story);
  await expect(save(story)).rejects.toThrow("déjà");
  await expect(save(style)).rejects.toThrow("huit");
  const { cards } = await state();
  const id = cards.find((card) => card.kind === "story")._id;
  await expect(bob.mutation(agent.studio.saveCard, { ...story, id })).rejects.toThrow("introuvable");
  await expect(save({ ...story, id: cards[0]._id })).rejects.toThrow("incompatible");
  await expect(save({ ...style, id })).rejects.toThrow("incompatible");
  await save({ ...story, id, description: "x".repeat(maxStoryGuideLength) });
  expect((await state()).cards.find((card) => card._id === id).description).toHaveLength(maxStoryGuideLength);
  await alice.mutation(agent.studio.removeCard, { draftKey, id });
  await save(story);
  expect((await state()).cards).toHaveLength(maxVisualCards + 1);
});

test("le fil conducteur guide le scénario sans être injecté dans chaque dessin, même sans mémoire", async () => {
  const { alice, queued, state } = await setup();
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...defaultOptions, includeMemory: false } });
  await alice.mutation(agent.studio.saveCard, story);
  await alice.mutation(agent.studio.saveCard, style);
  const { cards: [guide, ink] } = await state();
  const images = provider({
    message: "Iris arrive sur le quai.",
    commands: [{ tool: "generateImage", pageId: "p1", id: "scene", prompt: "Iris sur le quai",
      bounds: { x: 0, y: 0, width: 900, height: 600 } }],
  });
  const text = "Dessine Iris sur le quai.";
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, text, expectedCardIds: [guide._id, ink._id] });
  await alice.mutation(agent.studio.setCardEnabled, { draftKey, id: guide._id, enabled: false });
  const trace = (await state()).turns[0].trace;
  expect(trace.cards[1]).toEqual({ name: storyGuideName, kind: "story" });
  expect((await alice.query(agent.studio.traceCard, { id, index: 1 })).description).toBe(story.description);
  await queued.shift()();
  const [chat] = await requestsTo("/chat/completions");
  const input = JSON.parse(routerText(chat.messages[1]));
  expect(input.storyGuide).toBe(story.description);
  expect(input.request).toBe(text);
  expect(input.narrativeMemory).toBeUndefined();
  expect(input.cards).toEqual([{ name: style.name, kind: style.kind, description: style.description }]);
  const instructions = routerText(chat.messages[0]);
  expect(instructions).toContain("storyGuide");
  expect(instructions).toContain("N’avance pas les révélations");
  expect(instructions).not.toContain(story.description);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect(images[0]).toContain(style.description);
  expect(images[0]).not.toContain(story.description);
  await alice.mutation(agent.turns.finish, { id, applied: true });

  await alice.mutation(agent.turns.send, { ...sendArgs, requestId: crypto.randomUUID(), expectedCardIds: [ink._id] });
  await queued.shift()();
  const [, next] = await requestsTo("/chat/completions");
  expect(JSON.stringify(next.messages)).not.toContain(story.description);
  expect(JSON.stringify(next.messages)).not.toContain("storyGuide");
  const other = await alice.query(agent.studio.get, { draftKey, conversationKey: crypto.randomUUID() });
  expect(other.cards[0]).toMatchObject({ _id: guide._id, enabled: true });
});
