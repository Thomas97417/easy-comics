import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { closureHeader, closureSelection, retainAll } from "../account-closure";
import sharp from "sharp";
import { mockObjectTransfers, seedFile, testBlob } from "../testing/objects";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";

const page = { paginationOpts: { numItems: 20, cursor: null } };
const interactions = api.comicInteractions;
const owner = "alice";
beforeEach(() => jest.useFakeTimers());
afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); mock.restore(); });

async function setup() {
  const t = createConvexTest({
    "./comics/avatarWorker.ts": () => import("../convex/comics/avatarWorker"),
    "./auth.ts": () => import("../convex/auth"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicCreations.ts": () => import("../convex/comicCreations"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
  });
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Camille" };
  });
  const get = id => t.run(ctx => ctx.db.get(id));
  const client = subject => t.withIdentity({ subject });
  const author = client(owner);
  const reader = client("reader");
  const other = client("other");
  const project = await t.run(async ctx => {
    const original = await seedFile(ctx, new Blob(["editable"]));
    const image = await seedFile(ctx, new Blob(["drawing"]));
    const projectId = await ctx.db.insert("comicProjects", {
      ownerId: owner, draftKey: "prologue", title: "Prologue", original, pageCount: 1, revision: 1, updatedAt: 0,
    });
    return { projectId, original, image };
  });
  const { publicationId } = await t.mutation(internal.comics.publishing.publish, {
    projectId: project.projectId, ownerId: owner, name: "Alice", revision: 1,
    pages: [project.image], description: "", readingDirection: "rtl", firstPageAlone: true,
  });
  const { seriesId } = await get(publicationId);
  const read = () => t.query(api.comicPublications.get, { publicationId });
  const comment = async () => {
    await reader.mutation(interactions.comment, { publicationId, body: "Mon avis" });
    return (await reader.query(interactions.listComments, { ...page, publicationId })).page[0]._id;
  };
  return { t, get, author, reader, other, publicationId, seriesId, read, comment, ...project };
}

test("l’ordre manga et la couverture seule suivent le rendu public, y compris après une correction", async () => {
  const { t, read, projectId, publicationId } = await setup();
  expect(await read()).toMatchObject({ readingDirection: "rtl", firstPageAlone: true });
  const file = await t.run(async ctx => {
    await ctx.db.patch(projectId, { revision: 2 });
    return seedFile(ctx, new Blob(["second"]));
  });
  await t.mutation(internal.comics.publishing.publish, {
    projectId, revision: 2, baseVersion: 1, ownerId: owner, name: "Alice", description: "",
    readingDirection: "ltr", firstPageAlone: false, pages: [file],
  });
  expect(await read()).toMatchObject({ _id: publicationId, readingDirection: "ltr", firstPageAlone: false });
});

test("l’archivage garde le chapitre public, la corbeille le retire, la restauration reste privée", async () => {
  const { t, author, reader, get, projectId, publicationId, read, seriesId, original, image, comment } = await setup();
  const commentId = await comment();
  const move = (operation, user = author) => user.mutation(api.comicProjects.organizeProject, { operation, projectId, version: 1, revision: 1 });
  await expect(move("purge")).rejects.toThrow("corbeille");
  await expect(move("trash", reader)).rejects.toThrow("introuvable");
  await move("archive");
  expect(await read()).toBeTruthy();
  expect(await author.query(api.comicProjects.getMine, { projectId })).toBeNull();
  await move("trash");
  expect(await read()).toBeNull();
  expect((await get(seriesId)).isSearchable).toBe(false);
  await move("restore");
  expect(await read()).toBeNull();
  expect(await author.query(api.comicProjects.getMine, { projectId })).toMatchObject({ publicationIsPrivate: true });
  await author.mutation(api.comicProjects.setPublished, { projectId, published: true });
  expect((await read()).commentCount).toBe(1);
  await move("trash");
  await move("purge");
  await t.mutation(internal.comicProjects.eraseHistory, { projectId });
  await t.mutation(internal.comicProjects.eraseChapterData, { publicationId });
  for (const id of [projectId, publicationId, original, image, commentId]) expect(await get(id)).toBeNull();
  expect((await get(seriesId)).chapterCount).toBe(0);
  expect((await author.query(api.comicCreations.countMine, {})).projects.all).toBe(0);
});

test("un résumé et une couverture sont modifiables sans effacer la planche source", async () => {
  const { t, author, other, seriesId, get, image } = await setup();
  const fields = { seriesId, title: "Recueil", description: "Résumé corrigé", tags: [], releaseInfo: { status: "En cours", frequency: "" } };
  await expect(other.mutation(api.comicSeries.setTags, fields)).rejects.toThrow("introuvable");
  const file = await t.run(ctx => seedFile(ctx, new Blob(["illustration"])));
  await author.mutation(internal.comicSeries.saveIllustrated, { ...fields, file });
  expect(await get(seriesId)).toMatchObject({ cover: file, description: fields.description, customCover: true });
  await author.mutation(api.comicSeries.setTags, { ...fields, description: "", resetCover: true });
  expect(await get(seriesId)).toMatchObject({ cover: image, description: "" });
  expect(await get(image)).toBeTruthy();
  expect(await get(file)).toBeNull();
});

test("signalement, blocage et modération restent liés aux comptes même avec deux noms identiques", async () => {
  const { author, other, reader, publicationId, comment, read } = await setup();
  const commentId = await comment();
  const target = { commentId };
  const edit = { ...target, previous: "Mon avis", body: "Avis modifié" };
  await expect(other.mutation(interactions.editComment, edit)).rejects.toThrow();
  await expect(other.mutation(interactions.removeComment, target)).rejects.toThrow();
  await other.mutation(interactions.report, { ...target, reason: "Hors sujet" });
  await other.mutation(interactions.report, { ...target, reason: "Doublon" });
  await reader.mutation(interactions.editComment, edit);
  const reports = (await author.query(interactions.reports, page)).page;
  expect(reports).toHaveLength(1);
  expect(reports[0]).toMatchObject({ original: "Mon avis", body: edit.body });
  expect(reports[0].reporterId).toBeUndefined();
  expect((await other.query(interactions.reports, page)).page).toHaveLength(0);
  await expect(other.mutation(interactions.dismissReport, { id: reports[0]._id })).rejects.toThrow();
  await author.mutation(interactions.block, target);
  expect((await author.query(interactions.listComments, { ...page, publicationId })).page).toHaveLength(0);
  await expect(reader.mutation(interactions.comment, { publicationId, body: "Encore" })).rejects.toThrow();
  const blocked = (await author.query(interactions.blocked, page)).page[0];
  await expect(other.mutation(interactions.unblock, { id: blocked._id })).rejects.toThrow();
  await author.mutation(interactions.unblock, { id: blocked._id });
  await author.mutation(interactions.removeComment, target);
  expect((await read()).commentCount).toBe(0);
  expect((await author.query(interactions.reports, page)).page).toHaveLength(0);
});

test("fermeture du compte, les sources peuvent disparaître sans retirer le chapitre", async () => {
  const { t, get, read, projectId, image, original, comment } = await setup();
  const commentId = await comment();
  const close = (userId, projects, publications, comments) =>
    t.mutation(internal.comicCreations.closeAccount, { userId, projects, publications, comments });
  await close("reader", false, false, true);
  expect(await get(commentId)).toBeNull();
  expect((await read()).commentCount).toBe(0);
  await close(owner, true, false, false);
  const keep = (await read())._id;
  await t.mutation(internal.comicProjects.eraseHistory, { projectId, keep });
  expect(await get(original)).toBeNull();
  expect(await get(image)).toBeTruthy();
  expect(await get(projectId)).toBeNull();
  await close(owner, false, true, false);
  expect(await read()).toBeNull();
  expect(await get(image)).toBeNull();
});

test("un ancien chapitre peut reprendre les réglages du brouillon correspondant une seule fois", async () => {
  const { author, reader, t, projectId, publicationId, read } = await setup();
  await t.run(ctx => ctx.db.patch(publicationId, { readingDirection: undefined, firstPageAlone: undefined }));
  const fields = { version: 1, revision: 1, projectId, readingDirection: "rtl", firstPageAlone: true };
  const sync = api.comicProjects.syncReadingSettings;
  expect((await author.query(api.comicProjects.getMine, { projectId })).live.missingReadingSettings).toBe(true);
  await expect(reader.mutation(sync, fields)).rejects.toThrow();
  await expect(author.mutation(sync, { ...fields, version: 2 })).rejects.toThrow();
  await author.mutation(sync, fields);
  expect(await read()).toMatchObject({ _id: publicationId, readingDirection: "rtl", firstPageAlone: true });
  await expect(author.mutation(sync, { ...fields, readingDirection: "ltr" })).rejects.toThrow();
});

test("un ancien commentaire homonyme ne donne aucun droit d’auteur, la modération peut le traiter", async () => {
  const { reader, other, t, publicationId, get } = await setup();
  const commentId = await t.run(ctx => ctx.db.insert("comments", { publicationId, authorName: "Camille", body: "Avant" }));
  const target = { commentId };
  await expect(reader.mutation(interactions.removeComment, target)).rejects.toThrow();
  await expect(reader.mutation(interactions.block, target)).rejects.toThrow();
  await reader.mutation(interactions.report, { ...target, reason: "Insulte" });
  const previous = process.env.MODERATOR_USER_IDS;
  try {
    process.env.MODERATOR_USER_IDS = "staff, other";
    const [report] = (await other.query(interactions.reports, page)).page;
    expect(report.commentId).toBe(commentId);
    await other.mutation(interactions.dismissReport, { id: report._id });
    expect(await get(commentId)).toBeTruthy();
    await other.mutation(interactions.removeComment, target);
    expect(await get(commentId)).toBeNull();
  } finally {
    if (previous === undefined) delete process.env.MODERATOR_USER_IDS;
    else process.env.MODERATOR_USER_IDS = previous;
  }
});

test("Better Auth consomme les choix uniquement à la fermeture du compte concerné", async () => {
  const { t } = await setup();
  const userId = await t.run(async ctx => (await authComponent.adapter(ctx)({}).create({ model: "user", data: {
    name: "Léa", email: "lea@example.org", emailVerified: true, createdAt: new Date(), updatedAt: new Date(),
  } })).id);
  const request = selection => new Request("https://trame.test", { headers: { [closureHeader]: selection } });
  expect(closureSelection()).toEqual(retainAll);
  expect(closureSelection(request("inconnu"))).toBeNull();
  const choices = { userId, ...closureSelection(request("comments,publications")) };
  expect(choices).toEqual({ userId, projects: false, publications: true, comments: true });
  const tasks = async () => (await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect()))
    .filter(job => job.name === "comicCreations:closeAccount");
  await t.mutation(internal.comicCreations.prepareClosure, { ...choices, userId: "another" });
  await t.mutation(internal.comicCreations.prepareClosure, choices);
  expect(await tasks()).toHaveLength(0);
  await t.run(ctx => authComponent.adapter(ctx)({}).delete({ model: "user", where: [{ field: "id", value: userId }] }));
  expect(await tasks()).toMatchObject([{ args: [choices] }]);
  const remaining = await t.run(ctx => ctx.db.query("closureChoices").collect());
  expect(remaining.map(choice => choice.userId)).toEqual(["another"]);
});

test("le retrait des publications épargne le brouillon modifiable et retire les discussions de la série", async () => {
  const { t, get, original, projectId, publicationId, seriesId, comment } = await setup();
  const commentId = await comment();
  const entries = await t.run(async ctx => {
    const userId = "reader";
    return [
      await ctx.db.insert("seriesHearts", { seriesId, userId }),
      await ctx.db.insert("seriesLikes", { seriesId, userId, separateLike: true }),
      await ctx.db.insert("comicLibraryItems", { seriesId, userId, shelf: "favorite" }),
      await ctx.db.insert("comicReadingHistory", { publicationId, userId, updatedAt: Date.now() }),
    ];
  });
  const choices = { userId: owner, projects: false, publications: true, comments: false };
  await t.mutation(internal.comicCreations.closeAccount, choices);
  await t.mutation(internal.comicProjects.eraseChapterData, { publicationId });
  await t.mutation(internal.comicCreations.closeAccount, choices);
  expect(await get(seriesId)).toBeNull();
  for (const id of entries) expect(await get(id)).toBeNull();
  expect(await get(commentId)).toBeNull();
  expect(await get(publicationId)).toBeNull();
  expect((await get(projectId)).publicationId).toBeUndefined();
  expect(await get(original)).toBeTruthy();
});

test("la purge des conversations épargne les illustrations des fiches de la série et les autres projets", async () => {
  const { t, seriesId, get } = await setup();
  const scope = { ownerId: owner, draftKey: "prologue" };
  const fixtures = await t.run(async ctx => {
    const file = async draftKey => {
      const storage = await seedFile(ctx, new Blob([draftKey]));
      const id = await ctx.db.insert("agentFiles", { ownerId: owner, draftKey, storage });
      return { id, storage };
    };
    const privateFile = await file("prologue");
    const shared = await file("prologue");
    const other = await file("other");
    const card = await ctx.db.insert("agentCards", {
      ...scope, kind: "character", name: "Lou", description: "Aventurière", seriesId, image: shared.id,
    });
    const memory = await ctx.db.insert("agentMemories", { ...scope, pages: [] });
    return { card, shared, other, memory, privateFile };
  });
  await t.mutation(internal.comicProjects.eraseDraftData, { ...scope, cursor: null });
  const { card, shared, other, memory, privateFile } = fixtures;
  for (const id of [card, shared.id, shared.storage, other.id, other.storage]) expect(await get(id)).toBeTruthy();
  for (const id of [memory, privateFile.id, privateFile.storage]) expect(await get(id)).toBeNull();
});

test("une couverture saisie depuis le formulaire est réencodée, et un fichier invalide ne remplace rien", async () => {
  const { t, author, other, seriesId, get } = await setup();
  mockObjectTransfers();
  const image = await sharp({ create: { width: 150, height: 210, channels: 3, background: "red" } }).png().toBuffer();
  const fields = {
    seriesId, title: "Recueil", description: "Nouvelle édition", tags: [],
    releaseInfo: { status: "En cours", frequency: "" }, image: Uint8Array.from(image).buffer,
  };
  const action = api.comics.avatarWorker.saveSeriesCover;
  await expect(other.action(action, fields)).rejects.toThrow("introuvable");
  await author.action(action, fields);
  const { cover } = await get(seriesId);
  const bytes = await t.run(async ctx => (await testBlob(ctx, cover)).arrayBuffer());
  expect(await sharp(bytes).metadata()).toMatchObject({ format: "jpeg", width: 150, height: 210 });
  await expect(author.action(action, { ...fields, image: new ArrayBuffer(2) })).rejects.toThrow("illisible");
  expect((await get(seriesId)).cover).toBe(cover);
});

test("le format d’une série vide peut changer et reste cohérent dès le premier chapitre", async () => {
  const { author, seriesId, get, t } = await setup();
  const empty = await author.mutation(api.comicSeries.create, { title: "Les oiseaux", description: "", notes: "Projet" });
  const change = (id, webtoon) => author.mutation(api.comicSeries.setTags, { seriesId: id, webtoon, tags: [] });
  await change(empty._id, true);
  expect((await get(empty._id)).webtoon).toBe(true);
  await change(empty._id, false);
  expect((await get(empty._id)).webtoon).toBeUndefined();
  await expect(change(seriesId, true)).rejects.toThrow("format");
  await t.mutation(internal.comics.publishing.removeUser, { ownerId: owner, keepSeries: true });
  expect((await author.query(api.comicSeries.getMine, { seriesId: empty._id })).notes).toBe("Projet");
});
