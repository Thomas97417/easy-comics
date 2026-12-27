import { seedFile, signedObject } from "../testing/objects";
import { afterEach, expect, spyOn, test } from "bun:test";
import { agent, draftKey, restoreMocks, routerStream, sendArgs, setup } from "./fixtures";
import { defaultOptions } from "./models";
import { refine } from "./direction";
import { fonts } from "./font-guide";
import { soundGuide } from "./sound-guide";
import { effectGuide } from "./graphics";

afterEach(restoreMocks);
const context = JSON.parse(sendArgs.context);
const plan = {
  message: "Course", commands: [
    { tool: "createLayout", layout: "custom", frames: [{ id: "sky", bounds: { x: 40, y: 40, width: 920, height: 660 } }] },
    { tool: "generateImage", id: "sky", prompt: "Course" },
    { tool: "addEffect", panelId: "sky", id: "rain", effect: { pattern: "rain", weight: 20 }, opacity: 60 },
    { tool: "addSound", panelId: "sky", id: "sound", text: "BOUM", overflow: true, sound: { bend: 10 } },
  ].map(c => ({ pageId: "p1", ...c })),
};
const corrections = { message: "La pluie est peu visible dans le ciel sombre.", changes: [
  { id: "rain", opacity: 76, effect: { color: "#bbaabb" } }, { id: "sound", sound: { depth: 8 } },
] };

test("les modifications visuelles gardent les masques, textes, paramètres et illustrations approuvés", () => {
  const result = refine(plan, context, corrections).plan;
  expect(result.commands.slice(0, 2)).toEqual(plan.commands.slice(0, 2));
  expect(result.commands[2]).toMatchObject({ opacity: 76, effect: { pattern: "rain", weight: 20, color: "#bbaabb" } });
  expect(result.commands[3]).toMatchObject({ text: "BOUM", overflow: true, sound: { bend: 10, depth: 8 } });
  expect(plan.commands[2].opacity).toBe(60);
  const soundPreset = Object.keys(soundGuide)[0];
  const styled = refine(plan, context, { message: "Lettrage plus contrasté.", changes: [
    { id: "sound", soundPreset, rotation: -12, textStroke: { color: "#ffffff" } },
  ] });
  expect(styled.plan.commands[3]).toMatchObject({
    preset: soundPreset, rotation: -12, textStroke: { color: "#ffffff" }, text: "BOUM", sound: { bend: 10 },
  });
  expect(refine(plan, context, { message: "OK", changes: [{ id: "other", opacity: 5 }] }).plan).toBeUndefined();
  expect(() => refine(plan, context, { message: "OK", changes: [{ id: "sky", prompt: "Autre" }] })).toThrow();
});

async function applied(annotations) {
  const env = await setup();
  const { t, alice } = env;
  const settings = { ...defaultOptions, director: true };
  await alice.mutation(agent.studio.configure, { draftKey, settings });
  const image = new Blob([Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64")], { type: "image/png" });
  const file = (pending = false) => t.run(async ctx => ctx.db.insert("agentFiles", {
    ownerId: "alice", draftKey, storage: await seedFile(ctx, image), pending,
  }));
  const original = await file();
  const source = await t.run(ctx => ctx.db.insert("agentTurns", {
    ...sendArgs, annotations, ownerId: "alice", settings: defaultOptions, cards: [], status: "applied", outputs: [original],
    plan: JSON.stringify(plan), step: 1, running: false, spent: .07, costKnown: true,
  }));
  const id = await alice.mutation(agent.director.replay, { draftKey, source });
  const args = { id, compare: false, fingerprint: "a".repeat(64), renders: [await file(true)], geometry: "[]", warnings: false };
  return { ...env, source, args, original, file };
}

test("Directeur conserve les annotations, compare les rendus et ne refacture ni illustrations ni doublon", async () => {
  const annotations = [{ pageId: "p1", studio: {}, label: "Page 1", text: "Fais ressortir la pluie." }];
  const { alice, bob, source, args, original, file, queued, state } = await applied(annotations);
  const requests = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = new Request(input, init);
    expect(req.url).toEndWith("/chat/completions");
    requests.push(await req.json());
    const reply = requests.length === 1 ? corrections : { message: "B est plus lisible.", preferAfter: true };
    return routerStream({ content: JSON.stringify(reply) });
  });
  await expect(bob.mutation(agent.director.replay, { draftKey, source })).rejects.toThrow();
  await expect(bob.mutation(agent.director.begin, args)).rejects.toThrow();
  await alice.mutation(agent.director.begin, args);
  await alice.mutation(agent.director.begin, args);
  expect(queued.length).toBe(1);
  await queued.shift()();
  const first = (await state()).turns.at(-1);
  expect(first.direction).toMatchObject({ stage: "proposed", critique: corrections.message });
  expect(first.outputs).toEqual([original]);
  expect(first.text).toBe(sendArgs.text);
  expect(first.annotations).toEqual(annotations);
  const verify = { ...args, compare: true, renders: [...args.renders, await file(true)] };
  await expect(alice.mutation(agent.director.begin, { ...verify, fingerprint: "b".repeat(64) })).rejects.toThrow();
  await alice.mutation(agent.director.begin, verify);
  await queued.shift()();
  const last = (await state()).turns.at(-1);
  expect(last.direction).toMatchObject({ stage: "complete", preferAfter: true });
  expect(last.calls).toBe(2);
  expect((await alice.query(agent.keys.connection, {})).balanceRevision).toBe(2);
  expect(last.spent).toBeCloseTo(.02);
  expect(last.costs.images).toEqual([]);
  expect(last.operations).toMatchObject([
    { tool: "directComposition", target: "1 page", detail: "Ajustements proposés", cost: { amount: .01, known: true } },
    { tool: "compareComposition", detail: "Version ajustée recommandée", cost: { amount: .01, known: true } },
  ]);
  expect(requests.map(body => body.messages.at(-1).content.filter(p => p.type === "image_url").length)).toEqual([2, 2]);
  for (const [index, body] of requests.entries()) {
    const pictures = body.messages.at(-1).content.filter(p => p.type === "image_url");
    const urls = pictures.map(p => p.image_url.url);
    expect(urls.map(url => new URL(url).searchParams.get("preview"))).toEqual(index ? ["1200", "1200"] : ["900", "1200"]);
    for (const url of urls) expect(await signedObject(url)).toBeTruthy();
    const request = JSON.parse(body.messages.at(-1).content[0].text);
    expect(request).toMatchObject({ demande: sendArgs.text, annotations });
    expect(request.fonts).toEqual(index === 0 ? fonts : undefined);
    expect(request.sounds).toEqual(index === 0 ? soundGuide : undefined);
    expect(request.effects).toEqual(index === 0 ? effectGuide : undefined);
  }
  await alice.mutation(agent.turns.finish, { id: args.id, applied: true, after: true });
  const turns = (await state()).turns;
  expect(JSON.parse(turns.at(-1).plan).commands.find(c => c.id === "rain").opacity).toBe(76);
  expect(JSON.parse(turns[0].plan)).toEqual(plan);
});

test("l’annulation avant l’analyse ne consomme aucun appel", async () => {
  const { alice, args, queued } = await applied();
  const fetch = spyOn(globalThis, "fetch");
  await alice.mutation(agent.director.begin, args);
  await alice.mutation(agent.turns.finish, { id: args.id, applied: false });
  await queued.shift()();
  expect(fetch).not.toHaveBeenCalled();
});

test("la coupe d’un nouveau panorama conserve la gouttière et toute position imposée", () => {
  const cut = { tool: "cutPanel", pageId: "p1", id: "sky", secondId: "right", fixed: false,
    from: { x: .8, y: 0 }, to: { x: .2, y: 1 }, gap: 18 };
  const value = { ...plan, commands: [...plan.commands.slice(0, 2), cut] };
  const move = { from: { x: .6, y: 0 }, to: { x: .1, y: 1 } };
  const reply = { message: "La coupe traverse le casque.", changes: [{ id: "right", cut: move }] };
  expect(refine(value, context, reply).plan.commands[2]).toEqual({ ...cut, ...move });
  const fixed = { ...value, commands: [...value.commands.slice(0, 2), { ...cut, fixed: true }] };
  expect(refine(fixed, context, reply).plan).toBeUndefined();
  expect(cut.from.x).toBe(.8);
});

test("un échec de vision conserve la version initiale et ses coûts, sans nouvel appel", async () => {
  const { alice, args, queued, state } = await applied();
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async () => routerStream({ content: "incomplet" }));
  await alice.mutation(agent.director.begin, args);
  await queued.shift()();
  const turn = (await state()).turns.at(-1);
  expect(turn.direction.stage).toBe("failed");
  expect(turn.status).toBe("ready");
  expect(turn.spent).toBeCloseTo(.01);
  await alice.mutation(agent.director.begin, args);
  expect(fetch).toHaveBeenCalledTimes(1);
  await expect(alice.mutation(agent.turns.finish, { id: args.id, applied: true, after: true })).rejects.toThrow();
  await alice.mutation(agent.turns.finish, { id: args.id, applied: true });
  expect((await state()).turns.at(-1).plan).toBe(turn.plan);
});

test("le directeur affine les deux répliques et le trait sans remplacer la composition approuvée", () => {
  const bubble = { tool: "addBubble", id: "b", pageId: "p1", preset: "double", text: "Oh !\n\nToi ?",
    bounds: { x: 20, y: 30, width: 400, height: 300 }, fontSize: 32, secondFontSize: 28,
    bubbleStyle: { firstBounds: { x: .45, width: .55 } }, bubbleTail: { tailWidth: 7, tailSide: "bottom" } };
  const before = { message: "Bulles", commands: [bubble] };
  const changes = [{ id: "b", font: "kalam", secondFontSize: 24, bubbleStyle: {
    outline: "pencil", firstBounds: { height: .7 },
  }, bubbleTail: { anchor: { x: 1, y: .4 } } }];
  const next = refine(before, context, { message: "Lisibilité", changes }).plan.commands[0];
  expect(next).toEqual({ ...bubble, font: "kalam", secondFontSize: 24,
    bubbleStyle: { outline: "pencil", firstBounds: { x: .45, width: .55, height: .7 } },
    bubbleTail: { tailWidth: 7, anchor: { x: 1, y: .4 } } });
  expect(bubble.secondFontSize).toBe(28);
});
