import { afterEach, expect, test } from "bun:test";
import { draw } from "../convex/agent/openrouter";
import { agent, draftKey, provider, requestsTo, restoreMocks, sendArgs, setup } from "./fixtures";
import { chatModels, imageModels, optionsSchema, providerForModel, studioOnly, trameChat, trameImages } from "./models";

afterEach(restoreMocks);

test("OpenRouter personnel démarre avec Haiku et conserve les choix des conversations existantes", async () => {
  const { alice } = await setup();
  const { settings } = await alice.query(agent.studio.get, { draftKey });
  expect(settings.chatModel).toBe("anthropic/claude-haiku-5.5");
  expect(providerForModel(settings.chatModel)).toBe("openrouter");
  const gemini = { ...settings, chatModel: "google/gemini-3.8-flash" };
  await alice.mutation(agent.studio.configure, { draftKey, settings: gemini });
  const other = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, other);
  expect((await alice.query(agent.studio.get, other)).settings).toEqual(settings);
  expect((await alice.query(agent.studio.get, { draftKey })).settings).toEqual(gemini);
});

test("chaque modèle intégré est disponible avec une clé OpenRouter personnelle sans abonnement", async () => {
  const { alice } = await setup();
  const personal = (models) => Object.entries(models).filter(([, model]) => model.provider === "openrouter");
  for (const [included, all] of [[trameChat, chatModels], [trameImages, imageModels]]) {
    for (const [id, model] of Object.entries(included)) {
      expect(studioOnly(id)).toBe(model.tier === "studio");
      expect(providerForModel(id)).toBe("trame");
    }
    const labels = personal(all).map(([, model]) => model.label);
    for (const model of Object.values(all)) expect(labels).toContain(model.label);
  }
  for (const [imageModel] of personal(imageModels)) {
    const settings = optionsSchema.parse({ direct: false, chatModel: "anthropic/claude-sonnet-5.5", imageModel });
    expect(studioOnly(imageModel)).toBe(false);
    expect(providerForModel(imageModel)).toBe("openrouter");
    await alice.mutation(agent.studio.configure, { draftKey, settings });
  }
});

const personalChat = Object.entries(chatModels).filter(([, model]) => model.provider === "openrouter");
test.each(personalChat)("conversation personnelle via OpenRouter avec %s", async (chatModel, model) => {
  const { alice, queued, state } = await setup();
  provider({ message: "Bonjour", commands: [] });
  const settings = { direct: false, chatModel, imageModel: "google/gemini-nano-banana-3" };
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  await alice.mutation(agent.turns.send, { ...sendArgs, requestId: crypto.randomUUID() });
  await queued.shift()();
  expect((await state()).turns.at(-1).status).toBe("answered");
  const [input, init] = globalThis.fetch.mock.calls.at(-1);
  const request = new Request(input instanceof Request ? input.clone() : input, init);
  expect((await request.json()).model).toBe(model.model);
});

test("les variantes GPT Image via OpenRouter utilisent la qualité et Seedream utilise la résolution 2K", async () => {
  provider();
  for (const imageModel of ["trame/sunburst", "openrouter/gpt-image-2.6-flare", "trame/seedream", "trame/nano-banana-3"]) {
    await draw("test-only", { settings: { imageModel }, cards: [] }, { aspect: 1, prompt: "Une gare" }, []);
    const body = (await requestsTo("/images/jobs")).at(-1);
    expect(body.response_format).toBe("url");
    expect(body.model).toBe(imageModels[imageModel].model);
    if (body.model.startsWith("openai/")) {
      expect(body.quality).toBe("medium");
      expect(body.resolution).toBeUndefined();
    } else {
      expect(body.resolution).toBe(imageModel === "trame/seedream" ? "2K" : "1K");
      expect(body.quality).toBeUndefined();
    }
  }
});
