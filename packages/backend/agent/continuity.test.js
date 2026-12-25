import { afterEach, expect, test } from "bun:test";
import { referenceInputs, reviewInputs } from "../convex/agent/references";
import { signedObject } from "../testing/objects";
import { continuityNotes, visualContinuity } from "./continuity";
import { agent, provider, requestsTo, restoreMocks, sendArgs, setup } from "./fixtures";
import { overlayNotes } from "./overlays";
import { revisePlan, simulatePlan } from "./validate";

afterEach(restoreMocks);
const bounds = { x: 0, y: 0, width: 800, height: 600 };
const iris = { name: "Iris", appearance: "carré noir" };
const quay = { name: "Quai nord", appearance: "horloge rouge" };
const drawing = (id, characters, location, pageId = "p1") => ({
  tool: "generateImage", pageId, id, bounds, prompt: "Plan " + id, continuity: { characters, location },
});
const first = drawing("arrivee", [iris], quay);
const other = drawing("coupe", [{ name: "Jules" }], { name: "Toit" });
const last = drawing("retour", [{ name: "IRIS" }], { name: "Quai Nord" }, "suite");
const page = { tool: "createPage", pageId: "suite", width: 1000, height: 1400, name: "Retour" };

test("après exclusion et reprise, le retour au quai reçoit la vraie image du quai, jamais celle du toit", async () => {
  const { alice, t, state, queued } = await setup();
  const commands = [{ ...first, id: "exclue" }, first, other, page, last];
  const calls = provider({ message: "Suite", commands }, 3);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  expect(calls).toHaveLength(0);
  await alice.mutation(agent.turns.approve, { id, changes: [], excluded: ["0"] });
  while (queued.length) await queued.shift()();
  const [failed] = (await state()).turns;
  expect(failed.status).toBe("failed");
  expect(failed.outputs).toHaveLength(2);
  await alice.mutation(agent.turns.resume, { id });
  await queued.shift()();
  const [ready] = (await state()).turns;
  expect(ready.status).toBe("ready");
  expect(ready.outputs).toHaveLength(3);
  const key = await t.run(async ctx => (await ctx.db.get((await ctx.db.get(ready.outputs[0])).storage)).key);
  const jobs = await requestsTo("/images/jobs");
  expect(jobs).toHaveLength(4);
  expect(jobs[0].input_references).toBeUndefined();
  expect(jobs[1].input_references).toBeUndefined();
  for (const job of jobs.slice(2)) {
    expect(job.input_references).toHaveLength(1);
    const url = job.input_references[0].image_url.url;
    expect(new URL(url).pathname).toBe("/" + key);
    expect((await signedObject(url)).type).toBe("image/png");
    expect(job.prompt).toContain("carré noir");
    expect(job.prompt).toContain("horloge rouge");
    expect(job.prompt).not.toContain("Toit");
  }
  expect(ready.plan).not.toContain("sig=");
  expect(JSON.parse(ready.plan).commands.at(-1)).toEqual(last);
});

test("les références couvrent les sujets distincts, isolent les retouches et bornent les anciens plans", () => {
  const pictures = [first, { edit: true }, other, drawing("vide", [], quay),
    drawing("ensemble", [iris, { name: "Jules" }], quay)];
  expect(visualContinuity(pictures, 4).map(ref => ref.index)).toEqual([0, 2, 3]);
  expect(visualContinuity(pictures, 1)).toEqual([]);
  expect(visualContinuity([{}, { edit: true }, {}, {}, {}], 4).map(ref => ref.index)).toEqual([0, 3]);
  const revised = revisePlan({ message: "Quai", commands: [first] }, [{ index: 0, value: "Toit" }]);
  expect(revised.commands[0].continuity).toBeUndefined();
  expect(continuityNotes([first, last], 1)).toEqual(["Personnage · IRIS · carré noir", "Décor · Quai Nord · horloge rouge"]);
});

test("seuls les sujets, calques choisis et aperçus du message sont accessibles par numéro", () => {
  const turn = {
    sources: [{ layerId: "retouche", file: "original" }], messageSources: [
      { layerId: "dessin", file: "portrait" }, { layerId: "note", file: "annoté" },
    ],
    attachments: ["a", "b"], outputs: [],
    narrative: [1, 2, 3].map(page => ({ page, preview: "page" + page })),
    cards: [
      { kind: "character", name: "Iris", image: "iris" }, { kind: "character", name: "Jules", image: "jules" },
      { kind: "style", name: "Trait", image: "style" },
    ],
  };
  const continuity = { ...last.continuity, pages: [2, 99], references: [
    { number: 2, role: "horloge" }, { number: 3, role: "visage" }, { number: 4, role: "inconnu" },
  ] };
  const inputs = referenceInputs(turn, [{ continuity }], ["dessin"]);
  expect(inputs.map(ref => ref.fileId)).toEqual(["iris", "style", "b", "portrait", "page2"]);
  expect(inputs[3].label).toContain("visage");
});

test("le dessin réserve les emplacements du lettrage et de l’impact après découpe sans recevoir leurs textes", () => {
  const commands = [first,
    { tool: "cutPanel", pageId: "p1", id: first.id, columns: 2, gap: 16, newIds: ["droite"] },
    { tool: "addSound", pageId: "p1", panelId: "droite", id: "s", text: "TCHAK",
      bounds: { x: 500, y: 30, width: 200, height: 60 } },
    { tool: "addEffect", pageId: "p1", panelId: first.id, id: "e", effect: { pattern: "burst", centerY: 60 } },
  ];
  const result = simulatePlan({ message: "Impact", commands }, JSON.parse(sendArgs.context));
  const notes = overlayNotes(result, first.id).join(" ");
  expect(notes).toContain("x 75 %, y 10 %");
  expect(notes).toContain("x 25 %, y 60 %");
  expect(notes).not.toContain("TCHAK");
});

test("la relecture répartit ses quatre références entre les scènes et nomme les dessins concernés", () => {
  const cast = ["Iris", "Teo", "Rita", "Yan", "Jules"];
  const group = drawing("arrivee", cast.slice(0, 4).map(name => ({ name })), quay);
  const turn = {
    text: "", attachments: [], sources: [], outputs: ["a", "b", "c"],
    cards: cast.map(name => ({ name, kind: "character", image: name })),
  };
  const inputs = reviewInputs(turn, [group, other, last], []);
  expect(inputs.map(ref => ref.fileId)).toEqual(["Iris", "Jules", "Teo", "Rita"]);
  expect(inputs[0].label).toContain("arrivee, retour");
  expect(inputs[1].label).toContain("coupe");
});
