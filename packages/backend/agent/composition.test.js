import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, provider, requestsTo, respond, restoreMocks, routerStream, routerText, sendArgs, setup } from "./fixtures";
import { fonts } from "./font-guide";
import { soundGuide } from "./sound-guide";

afterEach(restoreMocks);
const text = "Crée une planche de deux cases, découpe un panorama et ajoute une trame de points et un son.";
const pageId = "p1";
const plan = (...commands) => ({ message: "La course", commands: commands.map(c => ({ pageId, ...c })) });
const layout = plan(
  { tool: "createLayout", layout: "custom", frames: [{ id: "sky", bounds: { x: 40, y: 40, width: 920, height: 560 } }] },
  { tool: "generateImage", id: "sky", prompt: "Course nocturne" },
  { tool: "cutPanel", id: "sky", secondId: "sea", gap: 20, from: { x: .5, y: 0 }, to: { x: .5, y: 1 } },
);
const ink = plan(
  { tool: "addEffect", panelId: "sea", id: "dots", effect: { pattern: "dots" }, opacity: 22 },
  { tool: "addSound", panelId: "sky", id: "s", text: "Fffshhh !", font: "bangers", sound: { slant: 30 } },
);
const next = (plan, nextStep) => ({ ...plan, nextStep });
const reply = value => routerStream({ content: JSON.stringify(value) });

test("l’agent découpe une illustration existante, transforme le groupe et conserve les liens sans appel image", async () => {
  const { alice, state, queued } = await setup();
  const context = {
    ...JSON.parse(sendArgs.context), selection: ["sky"],
    layers: [{ id: "sky", kind: "image", name: "Vue", locked: false, bounds: layout.commands[0].frames[0].bounds }],
  };
  const cut = {
    tool: "cutPanel", id: "sky", gap: 15, columns: 3, groupId: "panorama", fixed: true,
    cuts: [{ through: { x: .85, y: .5 }, perpendicularTo: 2, toStop: 2 }],
    newIds: ["middle", "top", "bottom"],
  };
  const proposal = plan(cut, { tool: "transformGroup", id: "panorama", scale: 1.2, rotation: 8, dy: -10 });
  const drawings = provider(proposal);
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs, context: JSON.stringify(context),
    text: "Découpe cette image en trois colonnes égales, recoupe celle de droite et incline le groupe.",
  });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("ready");
  expect(JSON.parse(turn.plan)).toEqual(proposal);
  expect(drawings).toHaveLength(0);
  const [request] = await requestsTo("/chat/completions");
  const system = routerText(request.messages[0]);
  const schema = JSON.parse(system.trim().split("\n").at(-1));
  for (const field of ["newIds", "groupAfterCut", "parallelTo", "perpendicularTo", "toStop", "transformGroup", "ungroupLayers"])
    expect(JSON.stringify(schema)).toContain(field);
  const links = { pages: [], layers: [...cut.newIds, cut.groupId].map(alias => ({ alias, id: crypto.randomUUID() })) };
  await alice.mutation(agent.turns.finish, { id, applied: true, links });
  expect((await state()).turns[0].trace.links).toEqual(links);
});

test("la même demande complexe peut être terminée directement sans relecture imposée", async () => {
  const { alice, state, queued } = await setup();
  const drawings = provider(next(layout, "finish"));
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 1 });
  expect(JSON.parse(turn.plan)).toEqual(layout);
  expect(drawings).toHaveLength(0);
  expect(queued).toHaveLength(0);
});

test("un effet oublié passe sous le son de la même case, avec le bon lien dans le détail", async () => {
  const { alice, state, queued } = await setup();
  const sound = { ...ink.commands[1], panelId: "sea" };
  const creativeNote = "Je place les lignes de vitesse derrière le bruitage pour préserver sa lisibilité.";
  respond(next(layout, "lettering"), next(plan(sound), "effects"), { ...plan(ink.commands[0]), creativeNote });
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(JSON.parse(turn.plan).commands).toEqual([...layout.commands, ink.commands[0], sound]);
  expect(turn.operations.at(-2)).toMatchObject({ status: "done", correctedCommands: [3], creativeNote });
  expect(turn.plan).not.toContain(creativeNote);
});

test("le modèle peut demander une relecture limitée aux sons", async () => {
  const { alice, state, queued } = await setup();
  const requests = respond(next(layout, "lettering"), next(plan(ink.commands[0]), "sounds"), plan(ink.commands[1]));
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 3, outputs: [] });
  expect(JSON.parse(turn.plan).commands).toEqual([...layout.commands, ...ink.commands]);
  const last = requests[2];
  const schema = JSON.parse(routerText(last.messages[0]).trim().split("\n").at(-1));
  expect(schema.properties.commands.items.anyOf.map(c => c.properties.tool.enum[0])).toEqual(["addSound"]);
  const input = JSON.parse(routerText(last.messages.at(-1)).split("\n").at(-1));
  expect(input.allowed).toEqual(["addSound"]);
  expect(input.cadres.map(c => c.id)).toEqual(["sky", "sea"]);
  expect(input.structure.commands.at(-1)).toEqual(ink.commands[0]);
  expect(turn.operations.at(-2)).toMatchObject({ tool: "reviewGraphics", status: "done", correctedCommands: [4] });
});

test("une relecture de séquence ne peut ni remplacer le plan ni commander une illustration", async () => {
  const { alice, state, queued } = await setup();
  const first = plan(
    { tool: "createLayout", layout: "split", frames: [{ id: "sky" }, { id: "sea" }] },
    ...["sky", "sea"].map(id => ({ tool: "generateImage", id, prompt: "Le quai" })),
  );
  respond(next(first, "graphics"), plan({ tool: "generateImage", id: "autre", prompt: "Autre dessin" }));
  await alice.mutation(agent.turns.send, { ...sendArgs, text: "Génère la suite en deux cases" });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 2, outputs: [] });
  expect(JSON.parse(turn.plan)).toEqual(first);
  expect(turn.operations.at(-2)).toMatchObject({ status: "review", tool: "reviewGraphics" });
  expect(queued).toHaveLength(0);
});

test("corrige seulement la finition invalide et soumet le plan complet avant tout dessin", async () => {
  const { alice, state, queued } = await setup();
  const requests = respond(next(layout, "lettering"), plan({ ...ink.commands[0], panelId: "absent" }), ink);
  await alice.mutation(agent.turns.send, { ...sendArgs, text });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "approval", calls: 3, costKnown: true, tokens: 450, outputs: [] });
  expect(turn.spent).toBeCloseTo(.06);
  expect(JSON.parse(turn.plan).commands).toEqual([...layout.commands, ...ink.commands]);
  expect(requests).toHaveLength(3);
  const schema = i => JSON.parse(routerText(requests[i].messages[0]).trim().split("\n").at(-1));
  expect(JSON.stringify(schema(0))).toContain("cutPanel");
  expect(JSON.stringify(schema(0))).toContain("addSound");
  expect(schema(0).properties.nextStep).toBeDefined();
  expect(requests[0].tools.length).toBeGreaterThan(0);
  expect(JSON.stringify(requests[0].tools)).not.toContain("nextStep");
  expect(schema(2).properties.nextStep).toBeUndefined();
  expect(JSON.stringify(schema(1))).not.toContain("generateImage");
  expect(routerText(requests[1].messages.at(-1))).toContain('"id":"sea","x":510');
  const stageData = i => JSON.parse(routerText(requests[i].messages.at(-1)).split("\n").at(-1));
  expect(stageData(0).fonts).toBeUndefined();
  expect(stageData(1).fonts).toEqual(fonts);
  expect(stageData(2).fonts).toEqual(fonts);
  expect(stageData(0).sounds).toBeUndefined();
  for (const i of [1, 2]) {
    expect(stageData(i).sounds).toEqual(soundGuide);
    expect(JSON.stringify(stageData(i).sounds)).not.toMatch(/"text"|CRAC!|Chut…/);
    expect(routerText(requests[i].messages[0])).toContain("texte libre obligatoire");
  }
  expect(routerText(requests[2].messages[0])).toContain("Corrige cette étape");
  expect(turn.operations.map(op => op.tool)).toEqual([
    "planArtwork", "planLettering", "repairPlan", "proposeChanges",
  ]);
  expect(turn.operations[0]).toMatchObject({ status: "done", cost: { amount: .01, known: true } });
  expect(turn.operations[1]).toMatchObject({ status: "corrected", cost: { amount: .02, known: true } });
  expect(turn.operations[2]).toMatchObject({
    status: "done", target: "Effets et lettrage", cost: { amount: .03, known: true }, repair: "model", correctedCommands: [3, 4],
  });
  expect(turn.planningUsage).toMatchObject({ calls: 3, cost: { amount: .06, known: true } });
  expect(turn.activity.join(" ")).not.toContain("à revoir");
  expect(queued).toHaveLength(0);
});

test("annuler entre deux étapes empêche tout nouvel appel payant", async () => {
  const { alice, queued, state, t } = await setup();
  const calls = spyOn(globalThis, "fetch").mockImplementation(async () => reply(next(layout, "lettering")));
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect((await state()).turns[0]).toMatchObject({ status: "planning", savedStages: 1 });
  await alice.mutation(agent.turns.finish, { id, applied: false });
  await queued.shift()();
  expect(calls).toHaveBeenCalledTimes(1);
  expect((await state()).turns[0].status).toBe("dismissed");
  expect((await t.run(ctx => ctx.db.get(id))).checkpoint).toBeUndefined();
});
