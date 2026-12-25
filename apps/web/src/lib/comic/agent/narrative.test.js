import { seedFile } from "@my-better-t-app/backend/testing/objects";
import { afterEach, expect, mock, test } from "bun:test";
import { agent, draftKey, provider, restoreMocks, routerPlanSchema, sendArgs, setup } from "@my-better-t-app/backend/agent/fixtures";
import { maxNarrativeText } from "@my-better-t-app/backend/agent/narrative";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { fillFrame, newPage, newPanel, newText } from "../model";
import { prepareNarrative, readNarrative, storyPages } from "./narrative";
import { readProject } from "./project";

afterEach(restoreMocks);

function drawnPage(index, text = "Dialogue " + index) {
  const page = newPage("Page " + index);
  const image = fillFrame(newPanel(page), new Blob(["image " + index], { type: "image/png" }));
  const bubble = { ...newText(page, "bubble"), text };
  page.layers.push({ kind: "group", id: crypto.randomUUID(), name: "Case 1", locked: false, layers: [image, bubble] });
  return page;
}

test("les quatre pages guident la suite sans pièces jointes, y compris après réouverture dans un autre fil", async () => {
  const { t, alice, bob, queued, state } = await setup();
  const comic = { title: "Apex", pages: [drawnPage(1), drawnPage(2), drawnPage(3), drawnPage(4, "Des conduits ?")] };
  const upload = mock((page) => t.run(async (ctx) => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", pending: true,
    storage: await seedFile(ctx, new Blob([page.name], { type: "image/jpeg" })),
  })));
  const summaries = ["Un drone surveille la ville.", "Alarme.", "Décodeur perdu.", "Iris signale les conduits."];
  const memory = summaries.map((summary, i) => ({ page: i + 1, summary }));
  const answer = { message: "Scène dans les conduits.", commands: [] };
  const draws = provider({ ...answer, memory });
  const conversation = { draftKey, conversationKey: crypto.randomUUID() };
  const ask = async (project, thread) => {
    const page = project.pages.at(-1);
    const narrative = await prepareNarrative(storyPages(project, page.id), thread.memory, new Map(), upload);
    await alice.mutation(agent.turns.send, {
      ...sendArgs, conversationKey: thread.key, requestId: crypto.randomUUID(), narrative,
      text: "Continuons avec la page 5.", context: JSON.stringify(readProject(project, page, new Set())),
    });
    await queued.shift()();
    const [input, init] = globalThis.fetch.mock.calls.at(-1);
    const request = await new Request(input, init).json();
    const parts = request.messages[1].content;
    return {
      data: JSON.parse(parts[0].text), schema: routerPlanSchema(request),
      images: parts.filter((p) => p.type === "image_url"),
    };
  };
  const first = await ask(comic, await state());
  expect(first.images).toHaveLength(4);
  expect(first.data.narrativeMemory.toSummarize).toEqual([1, 2, 3, 4]);
  expect(first.data.narrativeMemory.pages.at(-1).excerpt).toContain("Des conduits ?");
  expect(first.schema.properties.memory).toBeDefined();
  const stored = await state();
  expect(stored.memory.map((p) => p.summary)).toEqual(summaries);
  expect(stored.turns[0]).toMatchObject({ status: "answered", attachments: [], calls: 1 });
  expect(JSON.parse(stored.turns[0].plan)).toEqual(answer);
  expect((await bob.query(agent.studio.get, { draftKey })).memory).toEqual([]);
  expect((await alice.query(agent.studio.get, { draftKey: crypto.randomUUID() })).memory).toEqual([]);

  await alice.mutation(agent.studio.createConversation, conversation);
  const thread = await alice.query(agent.studio.get, conversation);
  const reopened = await decodeComicFile(encodeComicFile(comic));
  const next = await ask(reopened, { key: conversation.conversationKey, memory: thread.memory });
  expect(next.images).toHaveLength(1);
  expect(next.data.history).toEqual([]);
  expect(next.data.narrativeMemory.pages.map((p) => p.summary)).toEqual(summaries);
  expect(JSON.stringify(next.data)).not.toContain(stored.memory[0].fingerprint);
  expect(JSON.stringify(next.data)).not.toContain(stored.memory[0].preview);
  expect(next.schema.properties.memory).toBeUndefined();
  expect(upload).toHaveBeenCalledTimes(4);
  const mentioned = await prepareNarrative(storyPages(reopened, reopened.pages[3].id), thread.memory,
    new Map(), upload, "Fais revenir le drone de la page 1.");
  expect(mentioned.map((p) => !!p.preview)).toEqual([true, false, false, true]);
  expect(upload).toHaveBeenCalledTimes(4);
  expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  expect(draws).toEqual([]);
});

test("les bulles restent dans leur case même si la réplique de droite est placée plus haut", async () => {
  const left = drawnPage(1, "D’abord");
  const right = drawnPage(2, "Ensuite");
  for (const [page, x, y] of [[left, 50, 180], [right, 500, 140]]) {
    const [image, bubble] = page.layers[0].layers;
    Object.assign(image, { x, y: 50, name: page.name });
    Object.assign(bubble, { x, y });
  }
  left.layers.unshift(right.layers[0]);
  const [entry] = await readNarrative(storyPages({ pages: [left] }, left.id), []);
  expect(entry.excerpt).toBe("[Page 1]\nD’abord\n[Page 2]\nEnsuite");
});

test("les noms et décors rappellent une ancienne image après les pages citées, dans la limite de quatre", async () => {
  const pages = Array.from({ length: 6 }, (_, index) => drawnPage(index + 1));
  const story = storyPages({ pages }, pages.at(-1).id);
  const summary = ["Aïda sur la jetée", "Marché", "Mer", "Aïda", "Le phare", "Retour"];
  const memory = (await readNarrative(story, [])).map(({ page, fingerprint }, i) => ({
    pageId: page.id, fingerprint, preview: "p" + (i + 1), summary: summary[i],
  }));
  const upload = mock(async () => "remplacement");
  const input = await prepareNarrative(story, memory, new Map(), upload, "Aida sur la jetée, comme les pages 2 et 3.");
  expect(input.flatMap(item => item.preview ?? [])).toEqual(["p1", "p2", "p3", "p6"]);
  expect(upload).not.toHaveBeenCalled();
});

test("les personnages fréquents laissent une place à la prochaine planche à résumer", async () => {
  const pages = Array.from({ length: 6 }, (_, i) => drawnPage(i + 1));
  const story = storyPages({ pages }, pages.at(-1).id);
  const entries = await readNarrative(story, []);
  const memory = entries.slice(2).map(({ page, fingerprint }) => ({
    pageId: page.id, fingerprint, preview: page.name, summary: "Iris arrive sur le quai.",
  }));
  const input = await prepareNarrative(story, memory, new Map(), async page => page.name, "Iris retourne sur le quai.");
  expect(input.flatMap(item => item.preview ?? [])).toEqual(["Page 2", "Page 4", "Page 5", "Page 6"]);
});

test("après modification de la planche, le résumé manuel reste visible et modifiable avec l’extrait à jour", async () => {
  const { alice, state, queued } = await setup();
  const page = drawnPage(1, "Le quai");
  const read = async () => {
    const [entry] = await readNarrative(storyPages({ pages: [page] }, page.id), (await state()).memory);
    return entry;
  };
  const first = await read();
  await alice.mutation(agent.memory.correct, { draftKey, pageId: page.id, fingerprint: first.fingerprint, summary: "Au port" });
  page.layers[0].layers[1].text = "La gare";
  const current = await read();
  expect(current.cached).toMatchObject({ summary: "Au port", corrected: true });
  expect(current.excerpt).toContain("La gare");
  await alice.mutation(agent.memory.correct, {
    draftKey, pageId: page.id, fingerprint: current.fingerprint, summary: "À la gare",
    previousFingerprint: current.prior?.fingerprint, previous: current.prior?.summary,
  });
  expect((await read()).cached).toMatchObject({ summary: "À la gare", corrected: true });
  expect(queued).toHaveLength(0);
});

test("une planche corrigée garde son résumé mais renouvelle son aperçu si son image change", async () => {
  const page = drawnPage(1);
  const story = () => storyPages({ pages: [page] }, page.id);
  const [first] = await prepareNarrative(story(), [], new Map(), async () => "ancien");
  const memory = [{ ...first, corrected: true, summary: "Le quai" }];
  const upload = mock(async () => "nouveau");
  expect((await prepareNarrative(story(), memory, new Map(), upload))[0].preview).toBe("ancien");
  page.layers[0].layers[0].source = new Blob(["autre image"], { type: "image/png" });
  const [updated] = await prepareNarrative(story(), memory, new Map(), upload);
  expect(updated.preview).toBe("nouveau");
  expect(upload).toHaveBeenCalledTimes(1);
  expect((await readNarrative(story(), memory))[0].cached.summary).toBe("Le quai");
});

test("l’ordre, les groupes, les pages vides et les calques masqués suivent le canevas", async () => {
  const first = drawnPage(1);
  const second = drawnPage(2);
  const blank = newPage("Page 3");
  blank.layers.push(newPanel(blank));
  first.layers.push(
    { ...newText(first, "bubble"), text: "Secret", hidden: true },
    { ...newText(first, "text"), text: "Invisible", opacity: 0 },
    { ...newText(first, "text"), text: "Hors page", x: 1001 },
    { ...newText(first, "text"), text: "Ouverture", y: 0 },
  );
  const pages = [second, first, blank, drawnPage(4)];
  const story = storyPages({ pages }, blank.id);
  const upload = mock(async (page) => "file-" + page.id);
  const input = await prepareNarrative(story, [], new Map([[first, "manual"]]), upload);
  expect(input.map((p) => p.pageId)).toEqual([second.id, first.id]);
  expect(input[1].excerpt).toBe("Ouverture\n[Case]\nDialogue 1");
  expect(input[1].preview).toBe("manual");
  expect(upload).toHaveBeenCalledTimes(1);
  const memory = input.map((p) => ({ ...p, summary: "Ancien" }));
  const [image, bubble] = second.layers[0].layers;
  second.layers[0].layers = [{ ...image, source: new Blob(["image 8"], { type: "image/png" }) }, bubble];
  const changed = await readNarrative(storyPages({ pages }, blank.id), memory);
  expect(changed[0].cached).toBeUndefined();
  expect(changed[1].cached.summary).toBe("Ancien");
  first.layers[0].layers[1].text = "Autre dialogue";
  expect((await readNarrative(storyPages({ pages }, first.id), memory))[1].cached).toBeUndefined();
});

test("100 pages conservent leurs extraits dans le budget et les aperçus progressent par lots", async () => {
  const pages = Array.from({ length: 100 }, (_, i) => drawnPage(i, "Début" + "x".repeat(2200) + "Fin"));
  const story = storyPages({ pages }, pages.at(-1).id);
  const upload = mock(async (page) => "file-" + page.name);
  const first = await prepareNarrative(story, [], new Map(), upload);
  expect(first).toHaveLength(100);
  expect(first.reduce((sum, p) => sum + p.excerpt.length, 0)).toBeLessThanOrEqual(maxNarrativeText);
  expect(first.every((p) => p.excerpt.endsWith("Fin") && p.excerpt.includes("Début"))).toBe(true);
  expect(upload).toHaveBeenCalledTimes(4);
  const second = await prepareNarrative(story, first.filter((p) => p.preview).map((p) => ({ ...p, summary: "Lu" })), new Map(), upload);
  expect(second.flatMap((p, i) => p.preview ? [i] : [])).toEqual([93, 94, 95, 99]);
  expect(upload).toHaveBeenCalledTimes(7);
});
