import { seedFile } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { internalAction } from "../convex/_generated/server";
import { authComponent } from "../convex/auth";

const author = { ownerId: "a", name: "Camille" };
const paginationOpts = { cursor: null, numItems: 10 };
beforeEach(() => {
  jest.useFakeTimers();
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: author.name };
  });
  spyOn(authComponent, "getAnyUserById").mockResolvedValue({ _id: author.ownerId, name: author.name });
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

function setup() {
  const t = createConvexTest({
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comics/thumbnailWorker.ts": async () => ({ generate: internalAction(async () => false) }),
    "./comics/versions.ts": () => import("../convex/comics/versions"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
  });
  const owner = t.withIdentity({ subject: author.ownerId });
  const other = t.withIdentity({ subject: "b" });
  const file = value => t.run(ctx => seedFile(ctx, new Blob([value])));
  async function save(title, revision = 0, options = {}) {
    jest.advanceTimersByTime(10);
    const original = await file(title);
    const { project } = await t.mutation(internal.comicProjects.store, {
      original, title, ownerId: author.ownerId, draftKey: "test", revision, pageCount: 1, ...options,
    });
    return { projectId: project._id, original, revision: project.revision };
  }
  async function publish({ projectId, revision }, options = {}) {
    jest.advanceTimersByTime(10);
    return t.mutation(internal.comics.publishing.publish, {
      ...author, projectId, revision, pages: [await file("page " + revision)], description: "Résumé " + revision, ...options,
    });
  }
  const history = async projectId => (await owner.query(api.comics.versions.history, { projectId, paginationOpts })).page;
  const get = id => t.run(ctx => ctx.db.get(id));
  return { t, owner, other, save, publish, file, history, get };
}

test("une correction conserve le chapitre et les interactions, le brouillon restauré reste privé", async () => {
  const { t, owner, other, save, publish, file, history, get } = setup();
  const first = await save("Départ");
  const { projectId } = first;
  const { publicationId } = await publish(first);
  const old = await get(publicationId);
  await t.run(ctx => ctx.db.patch(publicationId, { likeCount: 12, commentCount: 3 }));
  const second = await save("Retour", 1, { pageCount: 2 });
  const pages = [await file("A"), await file("B")];
  const before = await owner.query(api.comicProjects.getMine, { projectId });
  expect(before).toMatchObject({ title: "Retour", revision: 2, publishedRevision: 1, live: { title: "Départ", pageCount: 1 } });
  expect((await publish(first)).status).toBe(409);
  expect((await publish(second, { pages })).status).toBe(409);
  const update = () => publish(second, { pages, baseVersion: 1 });
  expect(await update()).toEqual({ publicationId, usedUpload: true });
  expect((await update()).status).toBe(409);
  expect(await get(publicationId)).toMatchObject({
    _creationTime: old._creationTime, seriesId: old.seriesId, chapter: 1, pages,
    likeCount: 12, commentCount: 3, title: "Retour", searchText: "retour",
  });
  expect(await get(old.seriesId)).toMatchObject({ chapterCount: 1, cover: pages[0] });
  const entries = await history(projectId);
  expect(entries.map(v => v.number)).toEqual([2, 1]);
  expect(entries.map(v => v.current)).toEqual([true, false]);
  expect(entries[1]).not.toHaveProperty("original");
  expect(await owner.query(api.comicProjects.getMine, { projectId, revision: 1 })).toBeNull();
  const ref = { projectId, versionId: entries[1].id };
  expect(await t.query(internal.comics.versions.source, { ...ref, ownerId: "a" })).toBe(first.original);
  expect(await t.run(ctx => ctx.db.get(first.original))).toBeTruthy();
  await expect(other.query(api.comics.versions.history, { projectId, paginationOpts })).rejects.toThrow("introuvable");
  await expect(other.query(api.comics.versions.images, ref)).rejects.toThrow("introuvable");
  await expect(other.mutation(api.comicProjects.restore, { ...ref, revision: 2 })).rejects.toThrow("introuvable");
  const restored = await owner.mutation(api.comicProjects.restore, { ...ref, revision: 2 });
  expect(restored).toMatchObject({ title: "Départ", revision: 3, publishedRevision: 2, publicationVersion: 2 });
  await expect(owner.mutation(api.comicProjects.restore, { ...ref, revision: 2 })).rejects.toThrow("changé");
  expect((await get(publicationId)).pages).toEqual(pages);
  expect((await get(projectId)).original).toBe(first.original);
  await publish({ projectId, revision: 3 }, { baseVersion: 2 });
  expect((await history(projectId)).map(v => v.number)).toEqual([3, 2, 1]);
  expect((await get(publicationId)).title).toBe("Départ");
});

test("une sauvegarde de sécurité précède chaque remplacement et peut être restaurée", async () => {
  const { owner, save, history, get } = setup();
  const { projectId, original } = await save("Initial");
  await save("Remplacement", 1, { backup: true });
  const [backup] = await history(projectId);
  expect(backup.number).toBeUndefined();
  await owner.mutation(api.comicProjects.restore, { projectId, revision: 2, versionId: backup.id });
  expect((await get(projectId)).original).toBe(original);
  expect((await history(projectId)).map(v => v.title)).toEqual(["Remplacement", "Initial"]);
});

test("une correction hors ligne doit être confirmée et les notifications restent facultatives", async () => {
  const { t, owner, save, publish, get } = setup();
  const first = await save("Avant");
  const { projectId } = first;
  const { publicationId } = await publish(first);
  const { creatorId } = await get(publicationId);
  const jobs = () => t.run(async ctx => (await ctx.db.system.query("_scheduled_functions").collect())
    .filter(job => job.name.includes("comicNotifications")));
  const initial = await jobs();
  const second = await save("Après", 1);
  await owner.mutation(api.comicProjects.setPublished, { projectId, published: false });
  expect((await publish(second, { baseVersion: 1 })).status).toBe(409);
  await publish(second, { baseVersion: 1, republish: true });
  expect((await get(publicationId)).isPrivate).toBeUndefined();
  expect(await jobs()).toHaveLength(initial.length);
  const third = await save("Suite", 2);
  await t.run(async ctx => {
    await ctx.db.insert("creatorFollows", { userId: "b", creatorId });
    await ctx.db.insert("comicNotifications", { publicationId, recipientId: "b", read: true, publishedAt: Date.now() });
  });
  await publish(third, { baseVersion: 2, notify: true });
  expect(await jobs()).toHaveLength(initial.length + 2);
  const deliver = { publicationId, updatedAt: Date.now(), source: "creator", cursor: null };
  await t.mutation(internal.comicNotifications.deliver, deliver);
  await t.mutation(internal.comicNotifications.deliver, deliver);
  expect(await t.run(ctx => ctx.db.query("comicNotifications").collect())).toMatchObject([{ read: false, updated: true }]);
});

test("la sortie programmée conserve la source webtoon validée malgré une nouvelle sauvegarde", async () => {
  const { owner, t, save, publish, file, history, get } = setup();
  const series = await owner.mutation(api.comicSeries.create, { title: "Série", description: "", webtoon: true });
  const first = await save("Avant", 0, { slices: [1900] });
  const { projectId } = first;
  const publishAt = Date.now() + 60000;
  await publish(first, { seriesId: series._id, cover: await file("cover"), publishAt });
  await save("Après", 1, { slices: [900] });
  jest.setSystemTime(publishAt);
  await t.mutation(internal.comics.publishing.release, { projectId });
  const [version] = await history(projectId);
  expect(await get(projectId)).toMatchObject({ title: "Après", revision: 2, publishedRevision: 1 });
  await owner.mutation(api.comicProjects.restore, { projectId, revision: 2, versionId: version.id });
  expect(await get(projectId)).toMatchObject({ original: first.original, slices: [1900], publishedRevision: 3 });
});

test("les anciennes publications sans source certaine restent consultables après correction", async () => {
  const { t, owner, save, publish, history, get, file } = setup();
  const { projectId } = await save("Brouillon");
  const page = await file("rendu");
  await t.run(async ctx => {
    const creatorId = await ctx.db.insert("creators", { userId: "a", name: "Camille" });
    const publicationId = await ctx.db.insert("publications", {
      title: "Ancien", creatorId, description: "", pages: [page], likeCount: 0, commentCount: 0,
    });
    await ctx.db.patch(projectId, { publicationId, revision: 5 });
  });
  expect((await history(projectId))[0]).toMatchObject({ title: "Ancien", editable: false });
  await publish({ projectId, revision: 5 }, { baseVersion: 1 });
  const [, old] = await history(projectId);
  expect((await get(old.id)).pages).toEqual([page]);
  expect(await owner.query(api.comics.versions.images, { projectId, versionId: old.id })).toHaveLength(1);
});
