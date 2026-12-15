import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, draftKey, restoreMocks, setup } from "./fixtures";
import { maxDictationBytes, resolveDictation } from "./dictation";
import { defaultOptions, defaultOptionsByProvider } from "./models";

afterEach(restoreMocks);

const audio = new TextEncoder().encode("extrait").buffer;
const args = { audio, format: "webm", provider: "openrouter" };
const text = "Dessine une ville sous la pluie.";

test("la dictée suit le chat, puis le premier compte connecté et enfin le navigateur", () => {
  const keys = { openrouter: true, gemini: true, openai: true };
  const settings = defaultOptionsByProvider.openai;
  expect(resolveDictation(settings, keys).provider).toBe("openai");
  keys.openai = false;
  expect(resolveDictation({ ...settings, dictation: "auto" }, keys).provider).toBe("openrouter");
  keys.openrouter = false;
  expect(resolveDictation(settings, keys).provider).toBe("gemini");
  keys.gemini = false;
  expect(resolveDictation(settings, keys).provider).toBeUndefined();
});

test("avec Trame, la dictée automatique reste sur le navigateur même si une clé personnelle existe", () => {
  const keys = { trame: true, openrouter: true, gemini: false, openai: false };
  const settings = defaultOptionsByProvider.trame;
  expect(resolveDictation(settings, keys).provider).toBeUndefined();
  expect(resolveDictation({ ...settings, dictation: "openrouter" }, keys).provider).toBe("openrouter");
  keys.openrouter = false;
  expect(resolveDictation(defaultOptions, keys).provider).toBeUndefined();
});

test("un choix explicite prime sur le chat et ne bascule pas sur un autre compte payant", () => {
  const keys = { openrouter: true, gemini: true, openai: false };
  const choice = (dictation) => resolveDictation({ ...defaultOptions, dictation }, keys);
  expect(choice("gemini")).toMatchObject({ provider: "gemini", disconnected: false });
  expect(choice("browser").provider).toBeUndefined();
  keys.gemini = false;
  expect(choice("gemini")).toMatchObject({ provider: "gemini", disconnected: true });
  keys.openrouter = false;
  expect(choice("gemini").provider).toBeUndefined();
});

test("la solution de dictée est enregistrée par conversation et validée par Convex", async () => {
  const { alice } = await setup();
  const second = { draftKey, conversationKey: crypto.randomUUID() };
  await alice.mutation(agent.studio.createConversation, second);
  for (const dictation of ["browser", "openai", "openrouter", "gemini", "auto"]) {
    const settings = { ...defaultOptions, dictation };
    await alice.mutation(agent.studio.configure, { ...second, settings });
    expect((await alice.query(agent.studio.get, second)).settings).toEqual(settings);
    expect((await alice.query(agent.studio.get, { draftKey })).settings).toEqual(defaultOptions);
  }
  await expect(alice.mutation(agent.studio.configure, {
    ...second, settings: { ...defaultOptions, dictation: "unknown" },
  })).rejects.toThrow();
});

test("une dictée exige la clé du compte connecté et un enregistrement de taille valide", async () => {
  const { t, bob, alice } = await setup();
  const calls = spyOn(globalThis, "fetch").mockRejectedValue(new Error("Appel inattendu"));
  const action = agent.dictation.transcribe;
  await expect(t.action(action, args)).rejects.toThrow("Connectez-vous");
  await expect(bob.action(action, args)).rejects.toThrow("OpenRouter");
  await expect(alice.action(action, { ...args, provider: "gemini" })).rejects.toThrow("Google Gemini");
  await expect(alice.action(action, { ...args, audio: new ArrayBuffer(0) })).rejects.toThrow("vide");
  await expect(alice.action(action, { ...args, audio: new ArrayBuffer(maxDictationBytes + 1) }))
    .rejects.toThrow("volumineux");
  expect(calls).not.toHaveBeenCalled();
});

test("OpenRouter et OpenAI reçoivent uniquement le fichier et leur modèle de transcription", async () => {
  const { alice, state } = await setup();
  await alice.action(agent.providerKeys.save, { provider: "openai", apiKey: "test-openai" });
  const calls = spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ text: " " + text + " " }));
  for (const [provider, base, key, model] of [
    ["openrouter", "openrouter.ai/api", "test-only", "openai/whisper-large-v3-turbo"],
    ["openai", "api.openai.com", "test-openai", "gpt-transcribe"],
  ]) {
    expect(await alice.action(agent.dictation.transcribe, { ...args, provider })).toBe(text);
    const [url, options] = calls.mock.calls.at(-1);
    expect(url).toBe("https://" + base + "/v1/audio/transcriptions");
    expect(options.headers.Authorization).toBe("Bearer " + key);
    expect(options.body.get("model")).toBe(model);
    expect(options.body.get("file").type).toBe("audio/webm");
    expect(await options.body.get("file").text()).toBe("extrait");
  }
  expect(calls).toHaveBeenCalledTimes(2);
  expect((await state()).turns).toEqual([]);
});

test("Gemini reçoit directement l’audio et ne conserve pas l’interaction", async () => {
  const { bob } = await setup();
  await bob.action(agent.providerKeys.save, { provider: "gemini", apiKey: "test-gemini" });
  const calls = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    steps: [{ type: "model_output", content: [{ type: "text", text }] }],
  }));
  expect(await bob.action(agent.dictation.transcribe, { audio, format: "mp4", provider: "gemini" })).toBe(text);
  const [url, options] = calls.mock.calls[0];
  expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
  expect(options.headers["x-goog-api-key"]).toBe("test-gemini");
  expect(JSON.parse(options.body)).toEqual({
    model: "gemini-transcribe-1", store: false,
    input: [{ type: "audio", mime_type: "audio/m4a", data: btoa("extrait") }],
  });
});

test("un refus ou une réponse vide ne déclenche aucun deuxième appel", async () => {
  const { alice } = await setup();
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(new Response("secret", { status: 429 }))
    .mockResolvedValueOnce(Response.json({ text: "" }));
  await expect(alice.action(agent.dictation.transcribe, args)).rejects.toThrow("quota");
  await expect(alice.action(agent.dictation.transcribe, args)).rejects.toThrow("Aucune parole");
  expect(calls).toHaveBeenCalledTimes(2);
});
