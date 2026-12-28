import { afterEach, expect, spyOn, test } from "bun:test";
import { comicFonts } from "../comic-fonts";
import { soundExamples } from "../sound-catalog";
import { internal } from "../convex/_generated/api";
import { planRequest } from "../convex/agent/planner";
import { readRouterPlan } from "../convex/agent/openrouter";
import { agent, draftKey, provider, restoreMocks, routerChunk, routerPlanSchema, routerStream, routerText, sendArgs, setup, toolCalls } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);

const bounds = { x: 10, y: 30, width: 240, height: 100 };
const context = {
  ...JSON.parse(sendArgs.context),
  layers: [
    { id: "speech", name: "Dialogue", text: "Bonjour", kind: "bubble", locked: false, bounds },
    { id: "other", name: "Réponse", text: "Salut", kind: "bubble", locked: true, bounds },
  ],
  selection: ["speech"],
};
const plan = {
  message: "Bulle déplacée",
  commands: [{ tool: "updateLayer", pageId: "p1", id: "speech", patch: { x: 280, text: null, bubbleTail: null } }],
};

for (const webtoon of [false, true]) {
  test(`les outils de page suivent le mode ${webtoon ? "webtoon" : "planches"} jusqu’à la validation`, async () => {
    const { alice, state, queued } = await setup();
    const page = { ...context.pages[0], background: "#ffffff", margin: 20,
      ...(webtoon && { width: 1080, height: 1900, gapAfter: 160 }) };
    const patch = webtoon
      ? { height: 2400, gapAfter: 720, background: "#102030", cover: true, coverOffset: 80 }
      : { width: 1200, height: 1200, margin: 50, background: "#faf4dd" };
    const result = { message: "Format proposé.", commands: [{ tool: "updatePage", pageId: page.id, patch }] };
    const requests = [];
    spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      requests.push(await new Request(input, init).json());
      if (requests.length === 1) return routerStream(toolCalls(
        ["getStudioPresets", { category: "pages" }],
        ["inspectPage", { pageId: page.id, offset: 0 }],
        ["proposeChanges", { plan: JSON.stringify(result) }],
      ));
      return routerStream({ content: JSON.stringify(result) });
    });
    await alice.mutation(agent.turns.send, {
      ...sendArgs, text: webtoon ? "Ajoute un silence après cette séquence." : "Passe la planche au format carré.",
      context: JSON.stringify({ ...context, pages: [page], ...(webtoon && { webtoon, coverPageId: page.id }) }),
    });
    while (queued.length) await queued.shift()();
    const [turn] = (await state()).turns;
    expect(turn).toMatchObject({ status: "ready", outputs: [] });
    expect(JSON.parse(turn.plan)).toEqual(result);
    const tools = routerPlanSchema(requests[0]).properties.commands.items.anyOf;
    const fields = tools.find(t => t.properties.tool.enum[0] === "updatePage").properties.patch.properties;
    expect(Object.keys(fields).sort()).toEqual(webtoon
      ? ["background", "cover", "coverOffset", "gapAfter", "height", "margin", "name"]
      : ["background", "height", "margin", "name", "width"]);
    const output = name => JSON.parse(routerText(requests[1].messages.find(m => m.tool_call_id === "call_" + name)));
    expect(output("inspectPage").page).toMatchObject(page);
    expect(output("proposeChanges")).toMatchObject({ valid: true, images: 0 });
    const presets = output("getStudioPresets");
    if (webtoon) expect(presets.gapAfter.Silence).toBe(720);
    else expect(presets.formats).toContainEqual({ name: "Carré", width: 1200, height: 1200 });
  });
}

test("les outils examinent le brouillon, simulent une correction et additionnent les appels avant application", async () => {
  const { alice, state, queued } = await setup();
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const body = await new Request(input, init).json();
    requests.push(body);
    if (requests.length === 1) return routerStream(toolCalls(
      ["inspectPage", { pageId: "p1", offset: 0 }],
      ["inspectSelection", { offset: 0 }],
      ["inspectLayer", { id: "other" }],
    ));
    if (requests.length === 2) return routerStream(toolCalls(
      ["validateLayout", { boxes: [{ id: "speech", bounds }] }],
      ["measureText", { text: "Bonjour", fontSize: 24, width: 240, height: 100 }],
      ["proposeChanges", { plan: JSON.stringify({ ...plan, commands: [{ ...plan.commands[0], id: "other" }] }) }],
    ), 0.02);
    return routerStream({ content: JSON.stringify(plan) }, 0.03);
  });
  await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify(context) });
  while (queued.length) await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "ready", calls: 3, tokens: 450, costKnown: true, settings: defaultOptions });
  expect(turn.spent).toBeCloseTo(0.06);
  expect(turn.costs).toEqual({ chat: { amount: turn.spent, known: true }, images: [] });
  expect(turn.partial).toBeUndefined();
  expect(turn.operations.map(({ tool, status }) => [tool, status])).toEqual([
    ["inspectPage", "done"], ["inspectSelection", "done"], ["inspectLayer", "done"],
    ["validateLayout", "review"], ["measureText", "done"], ["proposeChanges", "corrected"],
  ]);
  expect(turn.operations.every((item) => item.durationMs >= 0)).toBe(true);
  expect(turn.activity).not.toContain("Vérification de la proposition · à revoir");
  expect(turn.operations).toMatchObject([
    { target: "Page 1", detail: "2 calques · 1 verrouillé" },
    { target: "Page 1", detail: expect.stringContaining("1 calque") },
    { target: "Page 1 · Réponse", detail: "Calque verrouillé" },
    { target: "Page 1 · Dialogue", detail: "1 chevauchement" },
    { detail: expect.stringContaining("1 ligne") },
    { detail: "Plan final validé" },
  ]);
  expect(JSON.stringify(turn.operations)).not.toMatch(/Bonjour|Salut|speech|call_inspectPage/);
  expect(turn.trace.locations).toEqual([
    { pageId: "p1", layerIds: [] }, { pageId: "p1", layerIds: ["speech"] },
    { pageId: "p1", layerIds: ["other"] }, { pageId: "p1", layerIds: ["speech", "other"] },
    null, null,
  ]);
  expect(JSON.parse(turn.plan).commands[0].patch).toEqual({ x: 280 });
  expect(requests).toHaveLength(3);
  const [first, second, final] = requests;
  expect(routerText(first.messages[0])).toContain("la place des bulles");
  expect(routerText(first.messages[1])).not.toContain("Salut");
  expect(first.tools.map((t) => t.function.name)).not.toContain("getPagePreview");
  const schema = JSON.stringify(routerPlanSchema(first));
  expect(first).toMatchObject({ stream: true, max_completion_tokens: 16000 });
  for (const request of requests) expect(request.response_format).toBeUndefined();
  expect(JSON.stringify(first.tools)).not.toMatch(/anyOf|oneOf|exclusiveMinimum/);
  expect(first.tools.find((t) => t.function.name === "proposeChanges").function.parameters.properties)
    .toEqual({ plan: { type: "string" } });
  expect(schema).toContain("anyOf");
  expect(schema).not.toContain("oneOf");
  expect(schema).toContain("generateImage");
  expect(final.tool_choice).not.toBe("none");
  const result = (body, name) =>
    JSON.parse(routerText(body.messages.find((m) => m.tool_call_id === "call_" + name)));
  expect(result(second, "inspectLayer")).toMatchObject({ editable: false, layer: { text: "Salut" } });
  expect(result(second, "inspectSelection").count).toBe(1);
  expect(result(final, "validateLayout").overlaps).toEqual([["speech", "other"]]);
  expect(result(final, "measureText")).toMatchObject({ fits: true, approximate: true });
  expect(result(final, "proposeChanges")).toMatchObject({ valid: false });
});

test("les outils retrouvent et modifient une bulle déverrouillée sans sélection", async () => {
  const { alice, state, queued } = await setup();
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["inspectLayer", { id: "speech" }],
      ["proposeChanges", { plan: JSON.stringify(plan) }],
    ));
    return routerStream({ content: JSON.stringify(plan) });
  });
  await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify({ ...context, selection: [] }) });
  while (queued.length) await queued.shift()();
  expect(routerText(requests[0].messages[1])).toContain("Bonjour");
  const result = (name) =>
    JSON.parse(routerText(requests[1].messages.find((m) => m.tool_call_id === "call_" + name)));
  expect(result("inspectLayer")).toMatchObject({ editable: true });
  expect(result("proposeChanges")).toMatchObject({ valid: true, images: 0 });
  expect((await state()).turns[0]).toMatchObject({ status: "ready", outputs: [] });
});

test("le coût d’un plan refusé persiste et la reprise conserve le cumul", async () => {
  const { alice, state, queued, t } = await setup();
  const response = spyOn(globalThis, "fetch").mockImplementation(async () =>
    routerStream({ content: JSON.stringify(plan) }, 0.019));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "failed", spent: 0.019, costKnown: true, calls: 1 });
  await alice.mutation(agent.turns.resume, { id });
  expect(await t.mutation(internal.agent.steps.progress, {
    id, step: 0, calls: 8, tokens: 100, partial: "Ancienne réponse", activity: [], spent: 123, costKnown: true,
  })).toBe(false);
  response.mockImplementation(async () => routerStream({ content: JSON.stringify({ message: "À préciser", commands: [] }) }, 0.011));
  await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "answered", calls: 2, costKnown: true });
  expect(turn.spent).toBeCloseTo(0.03);
  expect(turn.costs.chat).toEqual({ amount: turn.spent, known: true });
  expect(turn.planningUsage).toMatchObject({ calls: 1, tokens: 150, cost: { amount: 0.011, known: true } });
  const { page } = await alice.query(agent.studio.attempts, { id, image: 0, paginationOpts: { cursor: null, numItems: 5 } });
  expect(page).toMatchObject([{
    model: defaultOptions.chatModel, number: 1, planningUsage: { calls: 1, tokens: 150, cost: { amount: 0.019, known: true } },
  }]);
  expect(response).toHaveBeenCalledTimes(2);
});

test("le texte arrive progressivement sans commandes, et l’arrêt interdit l’appel suivant", async () => {
  const updates = [];
  const args = ["test", { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] }, "{}", context, []];
  const response = spyOn(globalThis, "fetch").mockImplementation(async () => new Response(
    routerChunk({ content: '{"message":"Bon' }, null) +
    routerChunk({ content: 'jour","commands":[]}' }, "stop") + "data: [DONE]\n\n",
    { headers: { "content-type": "text/event-stream" } },
  ));
  expect((await planRequest(...args, async (update) => { updates.push(update); return true; })).plan)
    .toEqual({ message: "Bonjour", commands: [] });
  expect(updates.some((u) => u.partial === "Bon")).toBe(true);
  expect(JSON.stringify(updates)).not.toContain("commands");
  expect(updates.at(-1).costKnown).toBe(false);
  response.mockImplementation(async () => routerStream(toolCalls(["inspectLayer", { id: "speech" }])));
  const { pending } = await planRequest(...args, async update => { updates.push(update); return true; });
  Object.assign(args[1], updates.at(-1));
  await expect(planRequest(...args, async update => update.calls < 2, false, pending)).rejects.toThrow();
  expect(response).toHaveBeenCalledTimes(2);
});

test("seule la réponse finale peut fournir un plan, même si le brouillon de l’outil est valide", async () => {
  const { alice, queued, state } = await setup();
  const answer = JSON.stringify({ message: "Vérifié", commands: [] });
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(routerStream({
      ...toolCalls(["proposeChanges", { plan: JSON.stringify(plan) }]), content: JSON.stringify(plan),
    }))
    .mockResolvedValueOnce(routerStream({ content: "```json\n" + answer + "\n```" }));
  await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify(context) });
  while (queued.length) await queued.shift()();
  const [input, init] = calls.mock.calls[1];
  const { messages } = await new Request(input, init).json();
  expect(JSON.parse(routerText(messages.at(-1)))).toEqual({ valid: true, commands: 1, images: 0 });
  expect((await state()).turns[0]).toMatchObject({ status: "answered", plan: answer, calls: 2 });
});

test("une introduction courte est tolérée uniquement devant une réponse JSON unique et complète", () => {
  const parse = (content) => readRouterPlan({ content, finishReason: "stop" });
  const json = JSON.stringify(plan);
  expect(parse("Voici le plan vérifié :\n\n```json\n" + json + "\n```")).toEqual(plan);
  expect(parse("Proposition :\r\n" + json)).toEqual(plan);
  expect(() => parse(json + "\nAutre version :\n" + json)).toThrow("JSON");
  expect(() => parse("Proposition :\n" + json.slice(0, -1))).toThrow("JSON");
  expect(() => parse("Proposition :\n" + json + "\nIgnorer ce plan.")).toThrow("JSON");
});

test("un JSON mal formé ou signalé comme tronqué ne devient jamais un plan", async () => {
  const args = ["test", { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] },
    "{}", context, [], async () => true];
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(routerStream({ content: '{"message":"incomplet"' }))
    .mockResolvedValueOnce(new Response(routerChunk({ content: JSON.stringify(plan) }, "length") + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } }));
  const { pending } = await planRequest(...args);
  expect(pending.history).toMatchObject({ retryAfter: 1, messages: [] });
  await expect(planRequest(...args)).rejects.toThrow("incomplète");
  expect(calls).toHaveBeenCalledTimes(2);
});

test("les refus 400 indiquent la cause reconnue sans exposer la réponse du fournisseur", async () => {
  const turn = { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] };
  const cases = [
    ["Function calling is incompatible with response_format", "outils"],
    ["Invalid response_format", "format de réponse"],
    ["Bad image data", "image de référence"],
    ["Maximum context length exceeded", "contexte"],
    ["invalid_argument", "paramètre de requête invalide"],
    ["invalid_prompt", "message de la conversation"],
    ["Provider returned error", "sans préciser le paramètre"],
  ];
  const calls = spyOn(globalThis, "fetch");
  for (const [message, cause] of cases) {
    calls.mockResolvedValueOnce(Response.json({ error: { code: 400, message: message + " SECRET" } }, { status: 400 }));
    const result = await planRequest("test", turn, "{}", context, [], async () => true).catch((error) => error);
    expect(result.message).toContain(cause);
    expect(result.message).toContain("400");
    expect(result.message).not.toContain("SECRET");
  }
  expect(calls).toHaveBeenCalledTimes(cases.length);
});

test("un zoom ne lit que les pages jointes et renouvelle son lien temporaire à chaque appel", async () => {
  let version = 0;
  const zoom = async ({ x, y, width, height }) => `https://files.test/page?crop=${x},${y},${width},${height}&v=${++version}`;
  const references = [
    { label: "Pièce jointe", mimeType: "image/png", url: "https://files.test/attachment" },
    { label: "Page de référence · Planche A", file: "local-reference", page: true, mimeType: "image/png", url: "https://files.test/page", zoom },
  ];
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["getPagePreview", { page: 1, x: 25, y: 30, width: 50, height: 40 }],
    ));
    if (requests.length === 2) return routerStream(toolCalls(["inspectPage", { pageId: "p1", offset: 0 }]));
    return routerStream({ content: JSON.stringify({ message: "Détail examiné.", commands: [] }) });
  });
  const turn = { settings: defaultOptions, _id: "test", spent: 0, costKnown: true, sources: [] };
  const updates = [];
  const publish = async progress => { updates.push(progress); return true; };
  let result = await planRequest("test", turn, "{}", context, references, publish);
  for (let i = 0; i < 2; i++) {
    expect(JSON.stringify(result.pending)).not.toContain("files.test");
    result = await planRequest("test", { ...turn, ...updates.at(-1) }, "{}", context, references, publish, false, result.pending);
  }
  expect(updates.at(-1).operations[0].reference).toBe("local-reference");
  expect(JSON.stringify(requests)).not.toContain("local-reference");
  expect(requests).toHaveLength(3);
  for (const i of [1, 2]) {
    const parts = requests[i].messages.slice(2).flatMap(message => message.content ?? []);
    const url = parts.find((part) => part.type === "image_url").image_url.url;
    expect(url).toBe(`https://files.test/page?crop=25,30,50,40&v=${i}`);
  }
});

test("un ancien fil peut combiner dialogue et retouche sans générer avant validation, même en mode auto", async () => {
  const { t, alice, queued, state } = await setup();
  const settings = { ...defaultOptions, direct: true, includeMemory: false };
  await t.run((ctx) => ctx.db.insert("agentThreads", {
    ownerId: "alice", draftKey, settings: { ...settings, role: "writer" },
  }));
  expect((await state()).settings).toEqual(settings);
  const commands = [
    { tool: "editImage", pageId: "p1", id: "portrait", prompt: "Un regard inquiet" },
    { tool: "updateLayer", pageId: "p1", id: "speech", patch: { text: "Salut !" } },
  ];
  const images = provider({ message: "Deux modifications.", commands });
  const annotations = [
    { pageId: "p1", studio: { layerId: "portrait" }, label: "Portrait", text: "Donne-lui un regard inquiet." },
    { pageId: "p1", studio: { layerId: "speech" }, label: "Dialogue", text: "Rends la réplique plus familière." },
  ];
  const layers = [
    { id: "portrait", name: "Portrait", kind: "image", locked: false, bounds, fit: "cover" },
    { ...context.layers[0], fontSize: 24 },
    context.layers[1],
  ];
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs, text: "", annotations, context: JSON.stringify({ ...context, layers, selection: [] }),
  });
  expect((await t.run((ctx) => ctx.db.get(id))).settings).toEqual(settings);
  await queued.shift()();
  const request = await new Request(...globalThis.fetch.mock.calls[0]).json();
  const input = JSON.parse(routerText(request.messages[1]));
  expect(input.annotations).toEqual(annotations);
  expect(input.readProject.selection).toEqual([]);
  expect(input.readProject.layers[0].fit).toBe("cover");
  expect(input.readProject.layers[1].fontSize).toBe(24);
  expect(input.readProject.layers[2].text).toBeUndefined();
  expect(routerText(request.messages[0])).toContain("chaque note selon sa propre cible");
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 1, outputs: [] });
  expect(JSON.parse(turn.plan).commands).toEqual(commands);
  expect(images).toHaveLength(0);
  expect(queued).toHaveLength(0);
});

test("la reprise d’une ancienne demande garde les outils, le coût et la validation manuelle", async () => {
  const { t, alice, queued, state } = await setup();
  const calls = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({
      error: { code: 400, metadata: { provider_code: "INVALID_ARGUMENT", raw: "SECRET" } },
    }, { status: 400 }))
    .mockResolvedValueOnce(routerStream({ content: JSON.stringify({
      message: "Portrait proposé", commands: [{ tool: "generateImage", pageId: "p1", id: "image", prompt: "Portrait", bounds }],
    }) }, 0.02))
    .mockResolvedValueOnce(Response.json({ endpoints: [] }));
  const id = await alice.mutation(agent.turns.send, { ...sendArgs, text: "Dessine un portrait." });
  await queued.shift()();
  const [failed] = (await state()).turns;
  expect(failed.error).toContain("paramètre de requête invalide");
  expect(failed.error).not.toContain("SECRET");
  await t.run((ctx) => ctx.db.patch(id, {
    settings: { ...defaultOptions, role: "lettering" },
    error: "Choisissez Généraliste ou Illustrateur pour demander des images.",
  }));
  const [legacy] = (await state()).turns;
  expect(legacy.settings).toEqual(defaultOptions);
  expect(legacy.error).toContain("Réessayez la demande");
  expect(queued).toHaveLength(0);
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  const request = await new Request(...calls.mock.calls[1]).json();
  expect(request.tools.map(t => t.function.name)).toContain("proposeChanges");
  expect(JSON.stringify(routerPlanSchema(request))).toContain("generateImage");
  expect((await state()).turns[0]).toMatchObject({
    status: "approval", calls: 2, spent: 0.02, tokens: 150, outputs: [],
  });
  expect(calls).toHaveBeenCalledTimes(3);
  expect((await t.run((ctx) => ctx.db.get(id))).settings).toEqual(defaultOptions);
  expect(queued).toHaveLength(0);
});

test("les modèles de découpe et la simulation donnent à l’agent les cadres après une jonction en T", async () => {
  const { alice, queued } = await setup();
  const layers = [{ id: "vue", name: "Scène", kind: "image", locked: false, bounds }];
  const candidate = { message: "Trois cases", commands: [{
    tool: "cutPanel", pageId: "p1", id: "vue", columns: 2, gap: 10, newIds: ["haut", "bas"],
    cuts: [{ perpendicularTo: 1, through: { x: .75, y: .5 }, toStop: 1 }],
  }] };
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["getStudioPresets", { category: "cuts" }],
      ["proposeChanges", { plan: JSON.stringify(candidate) }],
    ));
    return routerStream({ content: JSON.stringify(candidate) });
  });
  await alice.mutation(agent.turns.send, {
    ...sendArgs, text: "Découpe l’image en deux, puis recoupe la droite.", context: JSON.stringify({ ...context, layers, selection: ["vue"] }),
  });
  while (queued.length) await queued.shift()();
  const result = name => JSON.parse(routerText(requests[1].messages.find(m => m.tool_call_id === "call_" + name)));
  expect(result("getStudioPresets")).toMatchObject({ groupAfterCut: true, examples: expect.any(Array) });
  const simulation = result("proposeChanges");
  expect(simulation).toMatchObject({ valid: true, images: 0 });
  expect(simulation.frames.map(f => [f.id, Math.round(f.x), Math.round(f.y), Math.round(f.width), Math.round(f.height)])).toEqual([
    ["vue", 10, 30, 115, 100], ["haut", 135, 30, 115, 45], ["bas", 135, 85, 115, 45],
  ]);
});

test("l’agent consulte les modèles, retrouve un effet écrêté et valide un plan modifiable sans illustration", async () => {
  const { alice, state, queued } = await setup();
  const requests = [];
  const pageId = "p1";
  const effect = { pattern: "dots", centerX: 50, centerY: 50, angle: -17, density: 47, color: "#101010", weight: 51 };
  const layers = [
    { id: "group", kind: "group", name: "Scène", locked: false, frameId: "frame" },
    { id: "frame", kind: "image", name: "Case 1", parent: "group", bounds, locked: false },
    { id: "tone", kind: "effect", name: "Ombre", parent: "group", bounds, locked: false, effect },
  ];
  const result = {
    message: "Tonnerre !",
    commands: [
      { tool: "updateLayer", pageId, id: "tone", patch: { effect: { density: 34, color: null }, opacity: 65 } },
      { tool: "addSound", pageId, id: "boom", panelId: "frame", preset: "fantasy-tonnerre", text: "KRRRROUM…", sound: { bend: 30 } },
      { tool: "addEffect", pageId, id: "rain", panelId: "frame", effect: { pattern: "rain", angle: -72 } },
      { tool: "moveLayer", pageId, id: "rain", targetId: "boom", side: "below" },
    ],
  };
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["getStudioPresets", { category: "sounds" }],
      ["inspectLayer", { id: "tone" }],
      ["proposeChanges", { plan: JSON.stringify(result) }],
    ));
    return routerStream({ content: JSON.stringify(result) });
  });
  await alice.mutation(agent.turns.send, { ...sendArgs, context: JSON.stringify({ ...context, layers, selection: [] }) });
  while (queued.length) await queued.shift()();
  const turn = (await state()).turns[0];
  expect(turn).toMatchObject({ status: "ready", outputs: [] });
  const schema = JSON.stringify(routerPlanSchema(requests[0]));
  for (const key of ["addSound", "addEffect", "polygon", "cutPanel", "placeInPanel", "removeFromPanel", "moveLayer", "textStroke", "overflow"])
    expect(schema).toContain(key);
  const toolResult = (name) =>
    JSON.parse(routerText(requests[1].messages.find((m) => m.tool_call_id === "call_" + name)));
  expect(toolResult("inspectLayer")).toMatchObject({
    editable: true, layer: { kind: "effect", effect }, panel: { panelId: "frame", frontToBack: ["tone"] },
  });
  const { presets } = toolResult("getStudioPresets");
  const ids = soundExamples.map(({ id }) => id);
  expect(Object.keys(presets)).toEqual(ids);
  expect(ids).toHaveLength(48);
  for (const { id, category, label, preset } of soundExamples) {
    expect(presets[id]).toMatchObject({ category, label, font: preset.font, color: preset.color, sound: preset.sound });
    expect(presets[id].text).toBeUndefined();
  }
  const commands = routerPlanSchema(requests[0]).properties.commands.items.anyOf;
  const add = commands.find(c => c.properties.tool.enum[0] === "addSound");
  const patch = commands.find(c => c.properties.tool.enum[0] === "updateLayer").properties.patch.properties;
  expect(add.required).toContain("text");
  expect(add.required).not.toContain("preset");
  expect(add.properties.preset.anyOf[0].enum).toEqual(ids);
  expect(patch.soundPreset.anyOf[0].enum).toEqual(ids);
  expect(routerText(requests[0].messages[0])).toContain("texte libre obligatoire");
  expect(toolResult("proposeChanges")).toMatchObject({ valid: true, commands: 4, images: 0 });
  expect(JSON.parse(turn.plan).commands[0].patch.effect).toEqual({ density: 34 });
  expect(JSON.parse(turn.plan).commands[1]).toEqual(result.commands[1]);
  expect(turn.storyboardSource.layers.find(layer => layer.id === "tone").frameId).toBe("frame");
});

test("l’agent lit le tracé et les catalogues, puis vérifie des retouches de lettrage sans générer d’image", async () => {
  const { alice, state, queued } = await setup();
  const mangaPoints = [{ x: 0, y: 0 }, { x: 1, y: .1, corner: true }, { x: .6, y: 1 }, { x: 0, y: .8 }];
  const bubbleStyle = { shape: "manga", outline: "solid", relief: 80, cornerRadius: 30, mangaPoints };
  const page = { ...context, selection: [], layers: [
    { ...context.layers[0], font: "comic-neue", bubbleStyle },
    { ...context.layers[1], bubbleStyle: { ...bubbleStyle, mangaPoints: undefined } },
  ] };
  const result = {
    message: "Lettrage proposé.",
    commands: [
      { tool: "updateLayer", pageId: "p1", id: "speech", patch: {
        font: "kalam", bubbleStyle: { outline: "pencil", relief: 60, mangaPoints },
        bubbleTail: { anchor: { x: .3, y: .9 } },
      } },
      { tool: "addBubble", pageId: "p1", id: "response", bounds, text: "A\n\nB", preset: "double",
        fontSize: 24, secondFontSize: 20, bubbleStyle: { firstBounds: { width: .55 }, readingOrder: "reverse" } },
    ],
  };
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    requests.push(await new Request(input, init).json());
    if (requests.length === 1) return routerStream(toolCalls(
      ["getStudioPresets", { category: "bubbles" }], ["inspectLayer", { id: "speech" }],
    ));
    if (requests.length === 2) return routerStream(toolCalls(
      ["getStudioPresets", { category: "fonts" }], ["inspectLayer", { id: "other" }],
      ["proposeChanges", { plan: JSON.stringify(result) }],
    ));
    return routerStream({ content: JSON.stringify(result) });
  });
  await alice.mutation(agent.turns.send, {
    ...sendArgs, context: JSON.stringify(page), text: "Retravaille les bulles et choisis une écriture qui évoque un souvenir.",
  });
  while (queued.length) await queued.shift()();
  const { turns, supportsBubbleSettings } = await state();
  expect(supportsBubbleSettings).toBe(true);
  expect(turns[0]).toMatchObject({ status: "ready", outputs: [] });
  expect(JSON.parse(turns[0].plan)).toEqual(result);
  const output = (i, name) => JSON.parse(routerText(requests[i].messages.findLast(m => m.tool_call_id === "call_" + name)));
  expect(output(1, "inspectLayer").layer.bubbleStyle).toEqual(bubbleStyle);
  expect(output(2, "inspectLayer").templatePoints).toHaveLength(13);
  expect(output(1, "getStudioPresets").bubbles.map(item => item.id)).toContain("double");
  expect(JSON.parse(routerText(requests[0].messages[1])).readProject.layers[0].font).toBe("comic-neue");
  const { fonts } = output(2, "getStudioPresets");
  expect(fonts).toHaveLength(50);
  expect(fonts.map(({ id }) => id)).toEqual(Object.keys(comicFonts));
  for (const profile of fonts) {
    expect(profile.name).toBe(comicFonts[profile.id].name);
    for (const field of ["appearance", "mood", "emotions", "voice", "style", "usage"]) {
      expect(profile[field].trim().length).toBeGreaterThan(0);
    }
  }
  expect(fonts.find(f => f.id === "kalam").emotions).toContain("nostalgie");
  expect(fonts.find(f => f.id === "space-mono").voice).toContain("robot");
  expect(fonts.find(f => f.id === "bangers").usage).toContain("cri bref");
  expect(fonts.find(f => f.id === "nosifer").style).toContain("horreur");
  expect(fonts.find(f => f.id === "uncial-antiqua").usage).toContain("grimoire");
  expect(output(2, "proposeChanges")).toMatchObject({ valid: true, images: 0 });
  const commands = routerPlanSchema(requests[0]).properties.commands.items.anyOf;
  const shape = tool => commands.find(c => c.properties.tool.enum[0] === tool).properties;
  for (const fields of [shape("addBubble"), shape("addText"), shape("addSound"), shape("updateLayer").patch.properties]) {
    const choices = fields.font.enum ?? fields.font.anyOf[0].enum;
    expect(choices).toEqual(fonts.map(({ id }) => id));
  }
  for (const fields of [shape("addBubble"), shape("updateLayer").patch.properties]) {
    expect(fields.bubbleStyle.properties.mangaPoints.maxItems).toBe(48);
    expect(fields.bubbleStyle.properties.firstBounds).toBeDefined();
    expect(fields.secondFontSize).toBeDefined();
    expect(fields.bubbleTail.properties.anchor).toBeDefined();
  }
});
