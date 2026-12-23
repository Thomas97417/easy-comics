import { seedFile } from "../testing/objects";
import { fakeBucket } from "../testing/bucket";
import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import * as env from "../convex/env";
import { createConvexTest } from "../testing/convex";
import { seriesTags, validSeriesTags } from "../series-tags";

const originalEnv = { ...env };
const paginationOpts = { cursor: null, numItems: 12 };
const draft = { title: "Mars", description: "" };
const tags = ["Aventure", "Science-fiction", "Humour", "Isekai", "Shōnen", "Réincarnation", "Magie"];

const origin = "http://localhost:3001";
beforeAll(() => {
  mock.module("../convex/env", () => ({ ...originalEnv, SITE_URL: origin, BETTER_AUTH_URL: origin }));
});
afterAll(() => mock.module("../convex/env", () => originalEnv));
beforeEach(() => {
  jest.useFakeTimers();
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Camille" };
  });
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

async function setup() {
  const t = createConvexTest({
    "./http.ts": () => import("../convex/http"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicViews.ts": () => import("../convex/comicViews"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
  });
  const author = t.withIdentity({ subject: "author" });
  const reader = t.withIdentity({ subject: "reader" });
  const chapter = await t.run(async (ctx) => {
    const original = await seedFile(ctx, new Blob(["test"]));
    const projectId = await ctx.db.insert("comicProjects", {
      title: "Départ", ownerId: "author", draftKey: "test", pageCount: 1, original, revision: 1, updatedAt: 0,
    });
    return { ownerId: "author", name: "Camille", projectId, description: "", revision: 1, pages: [original] };
  });
  const list = async (tags, sort) => (await t.query(api.comicSeries.list, { tags, sort, paginationOpts })).page;
  return { t, author, reader, chapter, list };
}

test("les deux créations, la modification et le catalogue refusent les tags inconnus ou répétés", async () => {
  const { t, author, chapter } = await setup();
  const { _id: seriesId } = await author.mutation(api.comicSeries.create, draft);
  for (const invalid of [["Spam"], ["Action", "Action"], [...tags, "Magie"]]) {
    await expect(t.query(api.comicSeries.list, { tags: invalid, paginationOpts })).rejects.toThrow("tags");
    await expect(author.mutation(api.comicSeries.create, { ...draft, tags: invalid })).rejects.toThrow("tags");
    await expect(author.mutation(api.comicSeries.setTags, { seriesId, tags: invalid })).rejects.toThrow("tags");
    const result = await t.mutation(internal.comics.publishing.publish, { ...chapter, tags: invalid });
    expect(result).toMatchObject({ status: 400 });
  }
  expect((await author.query(api.comicSeries.listMine, { paginationOpts })).page).toMatchObject([{ tags: [] }]);
});

test("tous les tags sont cumulables et le catalogue reste linéaire lors d’une modification", async () => {
  const { t, author, chapter, list } = await setup();
  expect(validSeriesTags(seriesTags)).toBe(true);
  expect(seriesTags.some(tag => tag.includes(","))).toBe(false);
  const { _id: seriesId } = await author.mutation(api.comicSeries.create, { ...draft, tags });
  await t.mutation(internal.comics.publishing.publish, { ...chapter, seriesId });
  const keys = () => t.run(async ctx => (await ctx.db.query("seriesCatalog").collect()).map(row => row.tagKey ?? null));
  expect(await keys()).toHaveLength(tags.length + 1);
  await author.mutation(api.comicSeries.setTags, { seriesId, tags: seriesTags });
  expect(new Set(await keys())).toEqual(new Set([null, ...seriesTags]));
  expect(await list([...seriesTags].reverse())).toMatchObject([{ _id: seriesId, tags: seriesTags }]);
  await author.mutation(api.comicSeries.setTags, { seriesId, tags });
  expect(await keys()).toHaveLength(tags.length + 1);
  expect(await list([...tags, "Mecha"])).toEqual([]);
});

test("la publication HTTP associe les tags à la nouvelle série dès son premier chapitre", async () => {
  const { author, chapter, list } = await setup();
  spyOn(globalThis, "fetch").mockImplementation(fakeBucket());
  const form = new FormData();
  form.set("seriesTitle", draft.title);
  for (const tag of tags) form.append("tag", tag);
  form.append("page", new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" }), "page.jpg");
  const response = await author.fetch(`/comics/publication?projectId=${chapter.projectId}&revision=1`, {
    method: "POST", body: form,
  });
  expect(response.status).toBe(200);
  expect(await list(["Humour", "Aventure", "Shōnen", "Magie"])).toMatchObject([{ title: draft.title, tags }]);
  expect(await list(["Humour", "Fantasy"])).toEqual([]);
});

test("renommer la série depuis l’atelier conserve ses informations et le titre du chapitre", async () => {
  const { t, author, reader, chapter, list } = await setup();
  const info = { tags, notes: "Les décors", releaseInfo: { status: "En cours", frequency: "Le lundi" } };
  const { _id: seriesId } = await author.mutation(api.comicSeries.create, { ...draft, ...info });
  const { publicationId } = await t.mutation(internal.comics.publishing.publish, { ...chapter, seriesId });
  const change = { seriesId, title: "  La Cité  " };
  await expect(reader.mutation(api.comicSeries.rename, change)).rejects.toThrow("introuvable");
  await expect(author.mutation(api.comicSeries.rename, { seriesId, title: " " })).rejects.toThrow("titre");
  await author.mutation(api.comicSeries.rename, change);
  expect(await author.query(api.comicSeries.getMine, { seriesId })).toMatchObject({ ...info, title: "La Cité" });
  expect(await list(tags, "titre")).toMatchObject([{ _id: seriesId, title: "La Cité" }]);
  expect((await t.run(ctx => ctx.db.get(seriesId))).searchText).toBe("la cite");
  expect(await t.run(ctx => ctx.db.get(publicationId))).toMatchObject({ seriesId, chapter: 1, title: "Départ" });
  expect(await author.query(api.comicProjects.getMine, { projectId: chapter.projectId })).toMatchObject({
    title: "Départ", revision: 1, seriesId, publicationId,
  });
});

test("seul l’auteur peut modifier les tags et les filtres suivent visibilité, vues et mentions J’aime", async () => {
  const { t, author, reader, chapter, list } = await setup();
  const { _id: seriesId } = await author.mutation(api.comicSeries.create, { ...draft, tags });
  expect(await list(tags)).toEqual([]);
  const { publicationId } = await t.mutation(internal.comics.publishing.publish, { ...chapter, seriesId, tags: ["Sport"] });
  expect(await reader.query(api.comicSeries.get, { seriesId })).toMatchObject({ tags });
  await reader.mutation(api.comicViews.record, { publicationId, visitorKey: "a".repeat(64) });
  await reader.mutation(api.comicInteractions.likeSeries, { seriesId, liked: true });
  expect(await list(tags, "vues")).toMatchObject([{ viewCount: 1, likeCount: 1 }]);
  const change = { seriesId, tags: ["Sport", "Humour"], title: "L’échappée" };
  await expect(reader.mutation(api.comicSeries.setTags, change)).rejects.toThrow("introuvable");
  await expect(author.mutation(api.comicSeries.setTags, { ...change, title: " " })).rejects.toThrow("titre");
  await author.mutation(api.comicSeries.setTags, change);
  expect(await reader.query(api.comicSeries.get, { seriesId })).toMatchObject({ title: change.title });
  expect(await list(tags)).toEqual([]);
  expect(await list(["Humour"], "suivies")).toMatchObject([{ tags: change.tags, likeCount: 1 }]);
  const visibility = (published) => author.mutation(api.comicProjects.setPublished, { projectId: chapter.projectId, published });
  const counts = async () => (await t.query(api.comicSeries.tagCounts, { paginationOpts })).page;
  const updated = [{ tag: "Sport", count: 1 }, { tag: "Humour", count: 1 }];
  expect(await counts()).toEqual(updated);
  await visibility(false);
  expect(await counts()).toEqual([]);
  expect(await list(change.tags)).toEqual([]);
  await visibility(true);
  expect(await counts()).toEqual(updated);
  expect(await list(change.tags)).toMatchObject([{ _id: seriesId }]);
  await author.mutation(api.comicSeries.setTags, { seriesId, tags: [] });
  expect(await counts()).toEqual([]);
  expect(await list(["Sport"])).toEqual([]);
  expect(await list([], "titre")).toMatchObject([{ title: change.title, tags: [] }]);
});
