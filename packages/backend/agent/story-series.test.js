import { afterEach, expect, test } from "bun:test";
import { seedFile } from "../testing/objects";
import { api } from "../convex/_generated/api";
import { emptyPlan } from "../story-plan";
import { applyBoard } from "./story-edits";
import { agent, draftKey, respond, restoreMocks, sendArgs, setup, toolCalls } from "./fixtures";

afterEach(restoreMocks);
const title = "Le Lycée des Éveillés";
const plan = JSON.stringify({ ...emptyPlan, summary: "Le secret du lycée" });
const answer = { message: "Vérifie les deux chapitres.", commands: [] };

async function prepare(saved = false, ...edits) {
  const instance = await setup();
  const { t, alice, queued } = instance;
  const first = { number: 1, title: "L’admission", draftKey: crypto.randomUUID() };
  if (saved) {
    first.projectId = await t.run(async ctx => ctx.db.insert("comicProjects", {
      ownerId: "alice", draftKey: first.draftKey, title: first.title, webtoon: true, pageCount: 2,
      original: await seedFile(ctx, new Blob(["planche"])), revision: 1, updatedAt: Date.now(),
    }));
    first.revision = 1;
  }
  const members = [first, { number: 2, draftKey, title: "Le casier 17" }];
  const context = JSON.parse(sendArgs.context);
  context.pages[0].width = 1080;
  const send = { ...sendArgs, text: "Crée la série avec ces chapitres.",
    context: JSON.stringify({ ...context, webtoon: true }),
    workspace: { series: plan, chapter: JSON.stringify(emptyPlan), chapterNumber: 2,
      chapters: { published: 0, drafts: [1, 2], complete: true, members } } };
  const calls = respond(toolCalls(["readStoryGraph", { scope: "series", offset: 0 }]),
    toolCalls(["proposeSeries", { title }], ...edits), answer);
  const id = await alice.mutation(agent.turns.send, send);
  while (queued.length) await queued.shift()();
  const approve = { draftKey, id, scope: "collection", apply: true, series: { title, plan } };
  const all = () => t.run(ctx => ctx.db.query("series").collect());
  return { ...instance, all, calls, approve, send, first, members };
}

test("l’outil prépare une série privée sans exposer de clé au modèle ni rien créer avant validation", async () => {
  const { alice, bob, state, calls, approve, all, first, members } = await prepare(true);
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("answered");
  expect(JSON.stringify(calls)).not.toContain(first.draftKey);
  expect(JSON.stringify(calls)).not.toContain(first.projectId);
  expect(turn.operations.at(-1)).toMatchObject({ tool: "proposeSeries", detail: "2 chapitres à rattacher · À valider" });
  expect(turn.storyProposals[0].proposal).toMatchObject({ scope: "collection", title, members, webtoon: true });
  const decide = args => alice.mutation(agent.storyReview.decide, args);
  await expect(bob.mutation(agent.storyReview.decide, approve)).rejects.toThrow("introuvable");
  await expect(decide({ ...approve, series: undefined })).rejects.toThrow("séparément");
  await expect(decide({ ...approve, scope: ["collection"] })).rejects.toThrow("séparément");
  await expect(decide({ ...approve, series: { title: "Autre", plan } })).rejects.toThrow("proposition");
  await expect(decide({ ...approve, series: { title, plan: JSON.stringify(emptyPlan) } })).rejects.toThrow("changé");
  expect(await all()).toHaveLength(0);
  const seriesId = await decide(approve);
  expect(await decide(approve)).toBe(seriesId);
  expect(await all()).toHaveLength(1);
  const series = await alice.query(api.comicSeries.getMine, { seriesId });
  expect(series).toMatchObject({ title, webtoon: true, chapterCount: 0, plot: JSON.parse(plan),
    draftNumbers: members.map(({ draftKey, number }) => ({ draftKey, number })) });
  expect(await alice.query(api.comicSeries.get, { seriesId })).toBeNull();
  expect(await alice.query(api.comicProjects.getMine, { projectId: first.projectId }))
    .toMatchObject({ targetSeries: seriesId, title: first.title, revision: 2, archiveRevision: 1, pageCount: 2 });
  expect((await state()).turns[0].storyProposals[0]).toMatchObject({ outcome: "applied", proposal: { createdId: seriesId } });
});

test("écarter le rattachement ne crée aucune série et une proposition écartée reste sans effet", async () => {
  const { alice, approve, all } = await prepare();
  await alice.mutation(agent.storyReview.decide, { ...approve, series: undefined, apply: false });
  await expect(alice.mutation(agent.storyReview.decide, approve)).rejects.toThrow();
  expect(await all()).toHaveLength(0);
});

test("une trame et une fiche de la même réponse sont partagées après deux validations distinctes", async () => {
  const { alice, state, approve, all, first } = await prepare(false,
    ["proposeStoryChanges", { scope: "series", nodes: [{ id: "new:a", title: "La clé du casier" }] }],
    ["proposeReferences", { cards: [{ kind: "character", number: 0, name: "Inès", description: "Élève" }] }]);
  const [turn] = (await state()).turns;
  const changes = turn.storyProposals.find(entry => entry.proposal.scope === "series").proposal;
  const next = await applyBoard(JSON.parse(plan), changes, { pages: [] });
  await expect(alice.mutation(agent.storyReview.decide, approve)).rejects.toThrow("autres propositions");
  await alice.mutation(agent.storyReview.decide, { id: approve.id, draftKey, apply: true, scope: ["series", "references"] });
  expect(await all()).toHaveLength(0);
  await expect(alice.mutation(agent.storyReview.decide, approve)).rejects.toThrow("changé");
  const seriesId = await alice.mutation(agent.storyReview.decide, { ...approve, series: { title, plan: JSON.stringify(next) } });
  expect((await alice.query(api.comicSeries.getMine, { seriesId })).plot).toEqual(next);
  const other = await alice.query(agent.studio.get, { draftKey: first.draftKey, seriesId });
  expect(other.cards).toMatchObject([{ name: "Inès", seriesId }]);
});

test("une modification du compte invalide tout le rattachement avant la création", async () => {
  const { t, alice, first, approve, all } = await prepare(true);
  await t.run(ctx => ctx.db.patch(first.projectId, { folder: "archive" }));
  await expect(alice.mutation(agent.storyReview.decide, approve)).rejects.toThrow("chapitre 1");
  expect(await all()).toHaveLength(0);
});

test("deux conversations sur les mêmes brouillons locaux ne peuvent pas créer deux séries", async () => {
  const { alice, approve, send, all, queued } = await prepare();
  respond(toolCalls(["proposeSeries", { title }]), answer);
  const id = await alice.mutation(agent.turns.send, { ...send, requestId: crypto.randomUUID() });
  while (queued.length) await queued.shift()();
  await alice.mutation(agent.storyReview.decide, approve);
  await expect(alice.mutation(agent.storyReview.decide, { ...approve, id })).rejects.toThrow("déjà");
  expect(await all()).toHaveLength(1);
});
