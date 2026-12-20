import { afterEach, expect, spyOn, test } from "bun:test";
import { planRequest } from "../convex/agent/planner";
import { agent, restoreMocks, routerStream, routerText, sendArgs, setup } from "./fixtures";
import { defaultOptions, maxPlanningCalls } from "./models";
import { validatePlan } from "./validate";

afterEach(restoreMocks);
const context = JSON.parse(sendArgs.context);
const pageId = "suite";
const page = { tool: "createPage", pageId, name: "Suite", width: 1000, height: 1400 };
const layout = { tool: "createLayout", pageId, layout: "split", frames: [{ id: "haut" }, { id: "bas" }] };
const image = { tool: "generateImage", pageId, id: "haut", prompt: "Scène confidentielle", scene: "Le passage" };
const plan = (...commands) => ({ message: "La suite", commands: [page, layout, ...commands] });
const conflict = plan({ ...image, panelId: "haut" }, { ...image, id: "bas", panelId: "bas" });
const invalid = plan({ ...image, id: "dessin", panelId: "case_absente" });
const corrected = plan({ ...image, id: "dessin", panelId: "haut" });
const tool = { role: "assistant", tool_calls: [{
  index: 0, id: "inspect", type: "function", function: { name: "inspectPage", arguments: '{"pageId":"p1"}' },
}] };

function respond(...answers) {
  const calls = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = new Request(input, init);
    if (req.url.endsWith("/endpoints")) return Response.json({ endpoints: [] });
    calls.push(await req.json());
    const answer = answers.shift();
    if (!answer || !req.url.endsWith("/chat/completions")) throw new Error("Appel inattendu");
    return routerStream(answer.tool_calls ? answer : { content: JSON.stringify(answer) }, .01 * calls.length);
  });
  return calls;
}

async function run(answers, args = {}) {
  const { alice, state, queued } = await setup();
  const calls = respond(...answers);
  await alice.mutation(agent.turns.send, { ...sendArgs, text: "Génère une seconde page avec la suite", ...args });
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(queued).toHaveLength(0);
  expect(turn.outputs).toEqual([]);
  expect(JSON.stringify(turn.operations)).not.toMatch(/confidentielle|absente|Le passage|panelId/);
  return { calls, turn };
}

test("remplit les cases de la seconde page sans changer les dessins ni payer un second appel", async () => {
  expect(() => validatePlan(conflict, context)).toThrow("nouvel identifiant");
  const { calls, turn } = await run([conflict]);
  expect(calls).toHaveLength(1);
  expect(turn).toMatchObject({ status: "approval", calls: 1, spent: .01, tokens: 150 });
  expect(JSON.parse(turn.plan)).toEqual(plan(image, { ...image, id: "bas" }));
  expect(turn.operations).toMatchObject([
    { tool: "proposeChanges", status: "corrected", detail: expect.stringContaining("case") },
    { tool: "repairPlan", status: "done", repair: "local", correctedCommands: [2, 3], detail: expect.stringContaining("2 illustrations") },
  ]);
  expect(turn.operations[1].cost).toBeUndefined();
  expect(turn.activity.join(" ")).not.toContain("à revoir");
});

test("l’approbation partielle recale les corrections sur le plan retenu avant toute illustration", async () => {
  const { alice, state, queued } = await setup();
  const calls = respond(conflict);
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [], excluded: ["frame:haut"] });
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("drawing");
  expect(JSON.parse(turn.plan).commands[2].id).toBe("bas");
  expect(turn.operations.at(-1)).toMatchObject({ repair: "local", correctedCommands: [2] });
  expect(calls).toHaveLength(1);
});

test("l’agent revoit la proposition une seule fois sans outils et la soumet à validation", async () => {
  const { calls, turn } = await run([invalid, corrected]);
  expect(calls).toHaveLength(2);
  expect(calls[0].tools.length).toBeGreaterThan(0);
  expect(calls[1].tools?.length ?? 0).toBe(0);
  expect(routerText(calls[1].messages[0])).toContain("Corrige cette étape");
  expect(routerText(calls[1].messages[0])).not.toContain("case_absente");
  expect(routerText(calls[1].messages.at(-1))).toContain("case_absente");
  expect(turn).toMatchObject({ status: "approval", calls: 2, tokens: 300, costKnown: true });
  expect(turn.spent).toBeCloseTo(.03);
  expect(turn.planningUsage.cost.amount).toBeCloseTo(.03);
  expect(JSON.parse(turn.plan)).toEqual(corrected);
  expect(turn.operations).toMatchObject([
    { tool: "proposeChanges", status: "corrected", detail: expect.stringContaining("introuvable") },
    { tool: "repairPlan", repair: "model", status: "done", correctedCommands: [2], cost: { amount: .02, known: true } },
  ]);
});

for (const [issue, second] of [["une seconde erreur", invalid], ["la disparition du dessin", plan()]]) {
  test(issue + " bloque la proposition sans boucle", async () => {
    const { turn, calls } = await run([invalid, second]);
    expect(calls).toHaveLength(2);
    expect(turn.status).toBe("failed");
    expect(turn.error).toContain("correction automatique");
    expect(turn.plan).toBeUndefined();
    expect(turn.operations.map(op => op.status)).toEqual(["review", "review"]);
    expect(turn.spent).toBeCloseTo(.03);
  });
}

test("la correction d’un identifiant en double reste possible après un appel d’outil", async () => {
  const duplicate = plan(image, { ...image, id: "haut", panelId: "bas" });
  const valid = plan(image, { ...image, id: "autre", panelId: "bas" });
  const { turn, calls } = await run([tool, duplicate, valid]);
  expect(calls).toHaveLength(maxPlanningCalls);
  expect(turn.status).toBe("approval");
  expect(turn.operations.at(-1)).toMatchObject({ repair: "model", status: "done", correctedCommands: [3] });
  expect(JSON.parse(turn.plan)).toEqual(valid);
  expect(turn.spent).toBeCloseTo(.06);
});

test("un champ hors limites est corrigé sans perdre les métadonnées et sans publier la réponse de travail", async () => {
  const calls = respond(plan({ ...image, prompt: "" }), {
    ...corrected, conversationTitle: "Le passage", memory: [{ page: 1, summary: "Départ" }],
  });
  const updates = [];
  const turn = { _id: "test", settings: defaultOptions, text: sendArgs.text, spent: 0, costKnown: true };
  const result = await planRequest("test", turn, "{}", context, [], async update => {
    updates.push(update);
    return true;
  });
  expect(result).toEqual({ ...corrected, conversationTitle: "Le passage", memory: [{ page: 1, summary: "Départ" }] });
  expect(routerText(calls[1].messages.at(-1))).toContain("commands.2.prompt");
  expect(updates.filter(update => update.calls === 2).every(update => !update.partial)).toBe(true);
});

test("une case verrouillée reste protégée et l’agent ne choisit pas une autre cible", async () => {
  const layer = { id: "haut", name: "Case", kind: "panel", locked: true };
  const draft = { message: "Suite", commands: [{ ...image, pageId: "p1", panelId: "haut" }] };
  const { calls, turn } = await run([draft], { context: JSON.stringify({ ...context, layers: [layer] }) });
  expect(calls).toHaveLength(1);
  expect(turn.status).toBe("failed");
  expect(turn.operations).toMatchObject([{ status: "review", detail: expect.stringContaining("verrouillé") }]);
  expect(turn.plan).toBeUndefined();
});

test("le budget est partagé avec les outils, y compris au dernier appel", async () => {
  const { calls, turn } = await run([tool, tool, invalid]);
  expect(calls).toHaveLength(maxPlanningCalls);
  expect(turn.status).toBe("failed");
  expect(turn.operations.at(-1)).toMatchObject({ tool: "proposeChanges", status: "review" });
  expect(turn.error).toContain("Limite");
});

test("annuler la correction visible dans la trace empêche le deuxième appel", async () => {
  const calls = respond(invalid, corrected);
  const turn = { _id: "test", settings: defaultOptions, text: sendArgs.text, spent: 0, costKnown: true };
  const updates = [];
  await expect(planRequest("test", turn, "{}", context, [], async update => {
    updates.push(update);
    return !update.operations.some(op => op.tool === "repairPlan");
  })).rejects.toThrow("interrompue");
  expect(updates.at(-1)).toMatchObject({ partial: "", calls: 1 });
  expect(updates.at(-1).operations.at(-1)).toMatchObject({ repair: "model", status: "running" });
  expect(calls).toHaveLength(1);
});
