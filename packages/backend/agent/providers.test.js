import { objectWorker, seedFile, signedObject } from "../testing/objects";
import { origin } from "../testing/bucket";
import * as storage from "../convex/files/storage";
import { afterEach, expect, spyOn, test } from "bun:test";
import { internal } from "../convex/_generated/api";
import { seal, unseal } from "../convex/agent/vault";
import { planRequest } from "../convex/agent/planner";
import { agent, draftKey, restoreMocks, sendArgs, setup } from "./fixtures";
import { defaultOptionsByProvider } from "./models";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

afterEach(restoreMocks);

test("les aperçus directs sont privés et réservés au compte et au brouillon de la référence", async () => {
  const { t } = await setup();
  const fileId = await t.run(async ctx => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["source"], { type: "image/png" })),
  }));
  const ref = internal.agent.files.reference;
  const args = { ownerId: "alice", fileId, draftKey, size: 900 };
  expect(await t.query(ref, { ...args, ownerId: "bob" })).toBeNull();
  expect(await t.query(ref, { ...args, draftKey: crypto.randomUUID() })).toBeNull();
  const { url, mimeType } = await t.query(ref, args);
  expect(mimeType).toBe("image/jpeg");
  expect(new URL(url).searchParams.get("preview")).toBe("900");
  expect(await (await signedObject(url)).text()).toBe("source");
});

function eventStream(events) {
  return new Response(events.map((event) =>
    `${event.type ? `event: ${event.type}\n` : ""}data: ${JSON.stringify(event)}\n\n`,
  ).join(""), { headers: { "content-type": "text/event-stream" } });
}

for (const provider of ["gemini", "openai"]) {
  function response(body, output) {
    const chunks = Array.isArray(output) ? output : [output];
    return provider === "gemini" ? eventStream(chunks.map((text, i) => ({
      candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: i === chunks.length - 1 ? "STOP" : undefined }],
    }))) : eventStream([
      ...chunks.map(delta => ({ type: "response.output_text.delta", delta, item_id: "text" })),
      { type: "response.completed", response: { id: "result", model: body.model, status: "completed", output: [] } },
    ]);
  }

  function toolResponse(body, name, args) {
    if (provider === "gemini") return eventStream([{ candidates: [{ content: { role: "model", parts: [{
      functionCall: { id: "call_1", name, args }, thoughtSignature: "privateSignature",
    }] }, finishReason: "STOP" }] }]);
    const call = { type: "function_call", id: "fc_turn", name, call_id: "call_1", arguments: JSON.stringify(args) };
    const pieces = [call.arguments.slice(0, -6), call.arguments.slice(-6)];
    return eventStream([
      { type: "response.output_item.added", output_index: 0, item: { ...call, arguments: "" } },
      ...pieces.map(delta => ({ type: "response.function_call_arguments.delta", output_index: 0, item_id: call.id, delta })),
      { type: "response.function_call_arguments.done", output_index: 0, item_id: call.id, arguments: call.arguments },
      { type: "response.output_item.done", output_index: 0, item: call },
      { type: "response.completed", response: { id: "result", model: body.model, status: "completed", output: [call] } },
    ]);
  }

  test(`${provider} peut corriger une réponse JSON native illisible après une lecture`, async () => {
    const { alice, queued, state } = await setup();
    await alice.action(agent.providerKeys.save, { provider, apiKey: "test-" + provider });
    await alice.mutation(agent.studio.configure, { draftKey, settings: defaultOptionsByProvider[provider] });
    const requests = [];
    spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const body = await new Request(input, init).json();
      requests.push(body);
      if (requests.length === 1) return toolResponse(body, "readReferences", { kind: "all" });
      return response(body, requests.length === 2 ? '{"message":"brouillon tronqué'
        : JSON.stringify({ message: "Vérifié.", commands: [] }));
    });
    await alice.mutation(agent.turns.send, { ...sendArgs, workspace: {} });
    while (queued.length) await queued.shift()();
    const [turn] = (await state()).turns;
    expect(turn.status).toBe("answered");
    expect(requests).toHaveLength(3);
    expect(JSON.stringify(requests[2])).not.toContain("brouillon tronqué");
    expect(turn.operations.map(op => op.tool)).toEqual(["readReferences", "repairPlan"]);
  });

  test(`${provider} rend la fiche en lecture seule pendant l’appel et en attendant la réponse`, async () => {
    const updates = [];
    const cards = [{ number: 0, kind: "character", name: "Lou", description: "Navigatrice" }];
    spyOn(globalThis, "fetch").mockImplementation(async (input, init) =>
      toolResponse(await new Request(input, init).json(), "proposeReferences", { cards }));
    const turn = { _id: "test", settings: defaultOptionsByProvider[provider], costKnown: true, spent: 0, cards: [] };
    await planRequest("test", turn, "{}", JSON.parse(sendArgs.context), [], async progress => {
      updates.push(progress);
      return true;
    }, false, undefined, { boards: {}, drafts: [] });
    const groups = updates.flatMap(u => u.planningUsage.writing ?? []);
    const first = groups[0];
    expect(first).toMatchObject({ scope: "references", prepared: false,
      items: [{ title: "Lou", text: provider === "gemini" ? "Navigatrice" : "Navigatri" }] });
    expect(groups.at(-1)).toMatchObject({ prepared: true, items: [{ title: "Lou", text: "Navigatrice" }] });
    expect(JSON.stringify(updates)).not.toMatch(/privateSignature|call_1|fc_turn/);
  });

  test(`${provider} transmet l’intention et le bilan de la composition sans exposer la commande`, async () => {
    const creativeNote = "Je place la rupture au milieu de la planche.";
    const layout = { tool: "createLayout", pageId: "p1", layout: "split", frames: [{ id: "gauche" }, { id: "droite" }] };
    const output = JSON.stringify({ creativeNote, message: "Deux cases", nextStep: "finish", commands: [layout] });
    const updates = [];
    const requests = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const body = await new Request(input, init).json();
      const offset = output.indexOf('"message"');
      return response(body, [output.slice(0, offset), output.slice(offset)]);
    });
    const turn = { _id: "test", settings: defaultOptionsByProvider[provider], costKnown: true, spent: 0 };
    const result = await planRequest("test", turn, "{}", JSON.parse(sendArgs.context), [], async progress => {
      updates.push(progress);
      return true;
    });
    expect(requests).toHaveBeenCalledTimes(1);
    expect(updates.some(update => update.planningUsage.liveNote === creativeNote && !update.partial && !update.planningUsage.draft)).toBe(true);
    expect(updates.some(update => update.planningUsage.liveNote === creativeNote && update.partial === "Deux cases" &&
      update.planningUsage.draft?.kind === "layout")).toBe(true);
    expect(JSON.stringify(updates)).not.toMatch(/gauche|droite|frames|commands/);
    expect(result.plan).toEqual({ message: "Deux cases", commands: [layout] });
  });

  test(`l’agent enrichit la mémoire dans la réponse ${provider} sans appel dédié`, async () => {
    const { alice, queued, state } = await setup();
    await alice.action(agent.providerKeys.save, { provider, apiKey: "test-" + provider });
    await alice.mutation(agent.studio.configure, {
      draftKey, settings: defaultOptionsByProvider[provider],
    });
    const summary = "Iris a trouvé un passage.";
    const output = JSON.stringify({ nextStep: "finish", message: "Deux idées.", commands: [], memory: [{ page: 1, summary }] });
    let body;
    const calls = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      body = await new Request(input, init).json();
      return response(body, output);
    });
    await alice.mutation(agent.turns.send, {
      ...sendArgs, narrative: [{ pageId: "p1", fingerprint: "a".repeat(64), illustrated: false, excerpt: "Le passage est ici." }],
    });
    await queued.shift()();
    expect(calls).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(body)).toContain("Le passage est ici.");
    const schema = JSON.stringify(body.generationConfig ?? body.text.format);
    expect(schema).toContain('"memory"');
    expect(schema).toContain('"nextStep"');
    expect(schema).toContain("generateImage");
    expect(schema).toContain("editImage");
    const result = await state();
    expect(result.memory[0].summary).toBe(summary);
    expect(result.turns[0].status).toBe("answered");
  });

  test(`${provider} peut compléter un découpage avec le schéma natif de lettrage`, async () => {
    const { alice, queued, state } = await setup();
    await alice.action(agent.providerKeys.save, { provider, apiKey: "test-" + provider });
    await alice.mutation(agent.studio.configure, { draftKey, settings: defaultOptionsByProvider[provider] });
    const layout = { tool: "createLayout", pageId: "p1", layout: "split", frames: [{ id: "a" }, { id: "b" }] };
    const effect = { tool: "addEffect", pageId: "p1", id: "pluie", panelId: "b", effect: { pattern: "rain" } };
    const schemas = [];
    spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const body = await new Request(input, init).json();
      schemas.push(JSON.stringify(body.generationConfig ?? body.text.format));
      return response(body, JSON.stringify(schemas.length === 1
        ? { message: "Deux cases", commands: [layout], nextStep: "lettering" }
        : { message: "La pluie arrive", commands: [effect], nextStep: "finish" }));
    });
    await alice.mutation(agent.turns.send, { ...sendArgs, text: "Et si l’orage arrivait dans la seconde case ?" });
    while (queued.length) await queued.shift()();
    const [turn] = (await state()).turns;
    expect(turn).toMatchObject({ status: "ready", calls: 2 });
    expect(JSON.parse(turn.plan)).toEqual({ message: "La pluie arrive", commands: [layout, effect] });
    expect(schemas[0]).toContain("createLayout");
    expect(schemas[1]).toContain("addEffect");
    expect(schemas[1]).not.toContain("generateImage");
  });

  for (const name of ["inspectPage", "readChapter"]) test(`${provider} reçoit le résultat de ${name} dans la tâche suivante`, async () => {
    const { alice, queued, state } = await setup();
    await alice.action(agent.providerKeys.save, { provider, apiKey: "test-" + provider });
    await alice.mutation(agent.studio.configure, { draftKey, settings: defaultOptionsByProvider[provider] });
    const requests = [];
    const reading = name === "readChapter";
    const args = reading ? { mode: "continue", page: 0 } : { pageId: "p1", offset: 0 };
    spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const body = await new Request(input, init).json();
      requests.push(body);
      if (requests.length > 1) return response(body, JSON.stringify({ message: "Page lue", commands: [], nextStep: "finish" }));
      return toolResponse(body, name, args);
    });
    await alice.mutation(agent.turns.send, reading ? {
      ...sendArgs, narrative: [{ pageId: "p1", fingerprint: "a".repeat(64), illustrated: false, excerpt: "Le quai." }],
    } : sendArgs);
    await queued.shift()();
    expect(requests).toHaveLength(1);
    expect(JSON.stringify(await state())).not.toMatch(/privateSignature|call_1/);
    while (queued.length) await queued.shift()();
    const [turn] = (await state()).turns;
    expect(turn).toMatchObject({ status: "answered", calls: 2, operations: [{ tool: name, status: "done" }] });
    if (reading) expect(turn.operations[0].continueFrom).toBe(1);
    expect(requests).toHaveLength(2);
    if (provider === "gemini") {
      expect(JSON.stringify(requests[1].contents)).toContain("privateSignature");
      expect(JSON.stringify(requests[1].contents)).toContain("functionResponse");
    } else expect(requests[1].input).toContainEqual(expect.objectContaining({ type: "function_call_output", call_id: "call_1" }));
  });
}

test("les clés directes appartiennent à un compte et à un fournisseur", async () => {
  const { t, alice, bob } = await setup();
  const save = agent.providerKeys.save;
  await expect(t.action(save, { provider: "gemini", apiKey: "clé-inconnue" })).rejects.toThrow("Connectez-vous");
  await expect(alice.action(save, { provider: "gemini", apiKey: "two keys" })).rejects.toThrow("clé API valide");
  const geminiPreview = { prefix: "AQ.", suffix: "A9F2", maskedLength: "test-gemini-".length };
  const openaiKey = "sk-proj-test-openai-X7B2";
  await alice.action(save, { provider: "gemini", apiKey: "AQ.test-gemini-A9F2" });
  await bob.action(save, { provider: "openai", apiKey: ` ${openaiKey} ` });
  expect(await alice.query(agent.keys.connection, {})).toEqual({
    connected: true, gemini: true, keyPreviews: { gemini: geminiPreview },
  });
  expect(await bob.query(agent.keys.connection, {})).toEqual({
    connected: false,
    openai: true,
    keyPreviews: { openai: { prefix: "sk-proj-", suffix: "X7B2", maskedLength: "test-openai-".length } },
  });
  expect((await bob.query(agent.studio.get, { draftKey })).settings).toEqual(defaultOptionsByProvider.openai);
  const entry = await t.run((ctx) => ctx.db.query("agentProviderKeys")
    .withIndex("by_owner_provider", (q) => q.eq("ownerId", "bob").eq("provider", "openai")).unique());
  expect(entry.sealed).not.toContain(openaiKey);
  expect(unseal("bob", entry.sealed, "openai")).toBe(openaiKey);
  expect(() => unseal("bob", entry.sealed, "gemini")).toThrow();
  expect(() => unseal("alice", entry.sealed, "openai")).toThrow();

  await bob.action(save, { provider: "openai", apiKey: "sk-proj-test-replacement-Q5K8" });
  expect((await bob.query(agent.keys.connection, {})).keyPreviews).toEqual({
    openai: { prefix: "sk-proj-", suffix: "Q5K8", maskedLength: "test-replacement-".length },
  });

  await alice.mutation(agent.keys.disconnect, {});
  await bob.mutation(agent.keys.disconnectDirect, { provider: "gemini" });
  expect(await alice.query(agent.keys.connection, {})).toEqual({
    connected: false, gemini: true, keyPreviews: { gemini: geminiPreview },
  });
  await t.mutation(internal.agent.keys.removeUser, { ownerId: "bob" });
  expect(await bob.query(agent.keys.connection, {})).toEqual({ connected: false });
});

test("l’aperçu d’une ancienne clé appartient à son propriétaire et suit son remplacement", async () => {
  const { t, alice, bob } = await setup();
  const args = { provider: "gemini" };
  const sealed = seal("alice", "AIzaancienne-cle-L6D3", args.provider);
  const id = await t.run((ctx) => ctx.db.insert("agentProviderKeys", { ownerId: "alice", ...args, sealed }));
  const readPreview = async () => (await alice.query(agent.keys.connection, {})).keyPreviews?.gemini;

  await expect(t.action(agent.providerKeys.ensurePreview, args)).rejects.toThrow("Connectez-vous");
  await bob.action(agent.providerKeys.ensurePreview, args);
  expect(await readPreview()).toBeUndefined();
  expect(await bob.query(agent.keys.connection, {})).toEqual({ connected: false });

  await alice.action(agent.providerKeys.ensurePreview, args);
  const oldPreview = { prefix: "AIza", suffix: "L6D3", maskedLength: "ancienne-cle-".length };
  expect(await readPreview()).toEqual(oldPreview);
  expect((await t.run((ctx) => ctx.db.get(id))).sealed).toBe(sealed);

  const partialPreview = { prefix: "", suffix: "C1Z8" };
  await alice.mutation(internal.agent.keys.storeDirect, {
    ...args,
    sealed: seal("alice", "valeur-fictive-C1Z8", args.provider),
    preview: partialPreview,
  });
  await alice.mutation(internal.agent.keys.storeDirectPreview, { id, sealed, preview: oldPreview });
  expect(await readPreview()).toEqual(partialPreview);
  await alice.action(agent.providerKeys.ensurePreview, args);
  expect(await readPreview()).toEqual({ ...partialPreview, maskedLength: "valeur-fictive-".length });

  await alice.mutation(agent.keys.disconnectDirect, args);
  expect(await alice.query(agent.keys.connection, {})).toEqual({ connected: true });
});

test("le découpage Gemini et la retouche OpenAI utilisent la clé du fournisseur de chaque étape", async () => {
  const { t, alice, queued, state } = await setup();
  const gemini = defaultOptionsByProvider.gemini;
  const openai = defaultOptionsByProvider.openai;
  const settings = { ...gemini, imageModel: openai.imageModel };
  await alice.action(agent.providerKeys.save, { provider: "gemini", apiKey: "test-gemini" });
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  const file = await t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey,
    ownerId: "alice",
    storage: await seedFile(ctx, new Blob([Buffer.from(png, "base64")], { type: "image/png" })),
  }));
  const plan = {
    message: "Retouche du portrait.",
    commands: [{ tool: "editImage", pageId: "p1", id: "portrait", prompt: "De profil" }],
  };
  const imageKeys = [];
  const calls = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.origin === origin) {
      expect(request.method).toBe("POST");
      expect(url.searchParams.has("draw")).toBe(true);
      expect(url.href).not.toContain("test-");
      expect(await request.text()).not.toContain(png);
      const response = await objectWorker(input, init);
      expect(await response.clone().text()).not.toContain(png);
      return response;
    }
    if (url.hostname === "generativelanguage.googleapis.com") {
      expect(url.pathname).toEndWith("/models/gemini-3.8-flash:streamGenerateContent");
      expect(request.headers.get("x-goog-api-key")).toBe("test-gemini");
      const body = await request.json();
      expect(body.generationConfig.responseMimeType).toBe("application/json");
      const source = body.contents[0].parts.at(-1).fileData;
      expect(source.mimeType).toBe("image/png");
      expect((await signedObject(source.fileUri)).size).toBe(70);
      expect(JSON.stringify(body)).not.toContain(png);
      return eventStream([{ candidates: [{ content: { role: "model", parts: [{ text: JSON.stringify(plan) }] }, finishReason: "STOP" }] }]);
    }
    expect(url.href).toBe("https://api.openai.com/v1/images/edits");
    imageKeys.push(request.headers.get("authorization"));
    const body = await request.json();
    expect(body.model).toBe("gpt-image-2.6-flare");
    expect(body.prompt).toContain("Référence 1 : Calque portrait");
    expect((await signedObject(body.images[0].image_url)).type).toBe("image/png");
    if (imageKeys.length === 1) {
      return Response.json({ error: { code: "invalid_api_key", message: "incorrect api key test-refused" } }, { status: 401 });
    }
    return Response.json({ data: [{ b64_json: png }] });
  });

  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs,
    context: JSON.stringify({
      ...JSON.parse(sendArgs.context),
      selection: ["portrait"],
      layers: [{ id: "portrait", name: "Dessin", kind: "image", locked: false }],
    }),
    sources: [{ layerId: "portrait", file }],
  });
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "approval", settings, costKnown: false });
  await expect(alice.mutation(agent.turns.approve, { id, changes: [] })).rejects.toThrow("OpenAI");
  expect(calls).toHaveBeenCalledTimes(1);
  await alice.action(agent.providerKeys.save, { provider: "openai", apiKey: "test-refused" });
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  const failed = (await state()).turns[0];
  expect(failed.status).toBe("failed");
  expect(failed.error).toContain("Clé API refusée par OpenAI");
  expect(failed.error).not.toContain("test-refused");
  expect(imageKeys).toEqual(["Bearer test-refused"]);

  await alice.mutation(agent.studio.configure, { draftKey, settings: gemini });
  await alice.action(agent.providerKeys.save, { provider: "openai", apiKey: "test-replacement" });
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  const ready = (await state()).turns[0];
  expect(ready).toMatchObject({ status: "ready", settings });
  expect(ready.outputs).toHaveLength(1);
  expect(ready.costs).toEqual({ chat: { amount: 0, known: false }, images: [{ amount: 0, known: false }] });
  expect(imageKeys).toEqual(["Bearer test-refused", "Bearer test-replacement"]);
  expect(storage.storeFile).not.toHaveBeenCalled();
  const object = await t.run(async ctx => ctx.db.get((await ctx.db.get(ready.outputs[0])).storage));
  expect(object).toMatchObject({ contentType: "image/png", size: 70 });
  expect(object.key).toStartWith("agent/alice/");
  expect(JSON.stringify([object, ready])).not.toMatch(/test-replacement|sig=|base64/);
});

test("OpenAI planifie en JSON et Gemini génère une case après confirmation", async () => {
  const { t, alice, queued, state } = await setup();
  const gemini = defaultOptionsByProvider.gemini;
  const openai = defaultOptionsByProvider.openai;
  await alice.action(agent.providerKeys.save, { provider: "openai", apiKey: "test-openai" });
  await alice.action(agent.providerKeys.save, { provider: "gemini", apiKey: "test-gemini" });
  await alice.mutation(agent.studio.configure, { draftKey, settings: { ...openai, imageModel: gemini.imageModel } });
  const plan = {
    message: "Une case.",
    commands: [{ tool: "generateImage", pageId: "p1", id: "a", prompt: "Une gare", bounds: { x: 0, y: 0, width: 900, height: 900 } }],
  };
  const file = await t.run(async ctx => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["source"], { type: "image/jpeg" })),
  }));
  const calls = spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    if (request.url.startsWith(origin + "/")) {
      expect(request.method).toBe("POST");
      return objectWorker(input, init);
    }
    const body = await request.json();
    if (request.url === "https://api.openai.com/v1/responses") {
      expect(request.headers.get("authorization")).toBe("Bearer test-openai");
      const image = body.input.flatMap(x => x.content).find(x => x.type === "input_image");
      expect(await (await signedObject(image.image_url)).text()).toBe("source");
      expect(body).toMatchObject({ model: "gpt-6.1-sol", store: false, text: { format: { type: "json_schema", strict: true } } });
      return eventStream([
        { type: "response.output_text.delta", delta: JSON.stringify(plan), item_id: "text" },
        { type: "response.completed", response: { id: "result", model: body.model, status: "completed", output: [] } },
      ]);
    }
    expect(request.url).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
    expect(request.headers.get("x-goog-api-key")).toBe("test-gemini");
    expect(body).toMatchObject({ model: "gemini-nano-banana-2.1", store: false });
    expect(body.input[0].text).toContain("Une gare");
    expect(body.input[1]).toMatchObject({ type: "image", mime_type: "image/jpeg" });
    expect(await (await signedObject(body.input[1].uri)).text()).toBe("source");
    return Response.json({ status: "completed", steps: [{ type: "model_output", content: [{ type: "image", data: png, mime_type: "image/png" }] }] });
  });
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, attachments: [file] });
  await queued.shift()();
  expect((await state()).turns[0].status).toBe("approval");
  expect(calls).toHaveBeenCalledTimes(1);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "ready", outputs: [expect.any(String)] });
  expect(calls).toHaveBeenCalledTimes(3);
  expect(storage.storeFile).not.toHaveBeenCalled();
});
