import { seedFile } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { comicFileType } from "../comic-file";
import { validSeriesTags } from "../series-tags";
import { filenames } from "./manifest";
import { edition } from "./editions";
import { webtoonSamples } from "./webtoons";

const owner = { ownerId: "author", expectedName: "Thomas" };
const paginationOpts = { cursor: null, numItems: 20 };
const collection = internal.comics.importCollection;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

async function setup(account = owner, names = filenames) {
  const t = createConvexTest({
    "./comics/importCollection.ts": () => import("../convex/comics/importCollection"),
    "./comicCreations.ts": () => import("../convex/comicCreations"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSearch.ts": () => import("../convex/comicSearch"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
  const author = { _id: account.ownerId, name: account.expectedName };
  spyOn(authComponent, "getAnyUserById").mockImplementation(async (_, id) => id === author._id ? author : null);
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (identity) return { _id: identity.subject, name: identity.name };
  });
  const info = {};
  const files = await t.run(async (ctx) => {
    const ids = {};
    for (const name of names) {
      const contentType = name.endsWith(".comic") ? comicFileType : name.endsWith(".jpg") ? "image/jpeg" : "image/webp";
      const id = await seedFile(ctx, new Blob([name], { type: contentType }));
      const { size, sha256 } = await ctx.db.get(id);
      info[name] = { size, sha256, contentType };
      ids[name] = id;
    }
    return ids;
  });
  return { t, files, info, thomas: t.withIdentity({ subject: author._id, name: author.name }) };
}

test("l’import vérifie le compte, crée les projets et ne duplique pas la collection", async () => {
  const { t, files, thomas } = await setup();
  await expect(t.mutation(collection.publish, { ...owner, ownerId: "unknown", files })).rejects.toThrow("compte");
  await expect(t.mutation(collection.publish, { ...owner, files: {} })).rejects.toThrow("Fichier invalide");
  const result = await t.mutation(collection.publish, { ...owner, files });
  expect(result).toMatchObject({ imported: true, series: 9, publications: 14 });
  expect((await t.query(api.comicSearch.suggestions, { text: "neon" })).series).toMatchObject([{ title: "Néon Rush" }]);
  expect((await t.query(api.comicSearch.suggestions, { text: "eclair" })).chapters).toMatchObject([{ title: "Livraison éclair" }]);
  expect((await t.query(api.comicSearch.suggestions, { text: "thomas" })).creators).toMatchObject([
    { _id: result.creatorId, name: "Thomas", chapter: "La graine de Mars" },
  ]);
  expect(await t.mutation(collection.prepare, owner)).toEqual({ imported: true, uploads: [] });
  expect(await t.mutation(collection.publish, { ...owner, files })).toEqual({ imported: false });
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const sources = jobs.filter((job) => job.name === "comics/thumbnailWorker:generate").map((job) => job.args[0].source);
  expect(sources).toHaveLength(19);
  expect(new Set(sources).size).toBe(sources.length);
  const projects = await thomas.query(api.comicProjects.listMine, { paginationOpts });
  const works = await t.query(api.comicPublications.listByCreator, { creatorId: result.creatorId, paginationOpts });
  expect(projects.page).toHaveLength(14);
  expect(projects.page.map((p) => p.publicationId).sort()).toEqual(works.page.map((p) => p._id).sort());
  expect(works.page.every((chapter) => chapter.series?.chapter)).toBe(true);
  const { page: albums } = await thomas.query(api.comicSeries.listMine, { paginationOpts });
  expect(albums).toHaveLength(9);
  expect(albums.every((album) => album.cover)).toBe(true);
  const { page: authorSeries } = await t.query(api.comicSeries.listByCreator, { creatorId: result.creatorId, paginationOpts });
  expect(authorSeries.find(({ title }) => title === "La graine de Mars")).toMatchObject({ chapterCount: 1 });
  expect((await t.query(api.comicSeries.listMine, { paginationOpts })).page).toHaveLength(0);
});

test("les neuf séries importées ont trois tags distincts et apparaissent dans les filtres combinés", async () => {
  const { t, files } = await setup();
  await t.mutation(collection.publish, { ...owner, files });
  const { page } = await t.query(api.comicSeries.list, { paginationOpts });
  expect(page).toHaveLength(9);
  for (const { tags, genre } of page) {
    expect(validSeriesTags(tags)).toBe(true);
    expect(tags).toHaveLength(3);
    expect(tags[0]).toBe(genre);
  }
  const matches = await t.query(api.comicSeries.list, { tags: ["Humour", "Jeunesse"], paginationOpts });
  expect(matches.page.map(({ title }) => title).sort()).toEqual(["Cosmo Chat", "L’affaire des miettes", "Taxi du ciel"]);
});

test("Mes créations compte les collections entières et filtre les projets avant pagination", async () => {
  const { t, files, thomas } = await setup();
  await t.mutation(collection.publish, { ...owner, files });
  const draft = await t.run((ctx) => ctx.db.insert("comicProjects", {
    ownerId: owner.ownerId, draftKey: "draft", title: "Brouillon", pageCount: 1,
    original: files["neon-rush-2.comic"], revision: 1, updatedAt: 0,
  }));
  const list = (visibility, cursor = null) => thomas.query(api.comicProjects.listMine, {
    visibility, paginationOpts: { cursor, numItems: 12 },
  });

  const first = await list();
  expect(first.page).toHaveLength(12);
  expect(first.page.every((project) => project.publicationId)).toBe(true);
  const last = await list(undefined, first.continueCursor);
  expect(last.page.at(-1)._id).toBe(draft);

  const privateProjects = await list("private");
  expect(privateProjects.page.map((project) => project._id)).toEqual([draft]);
  expect(privateProjects.isDone).toBe(true);
  const published = await list("public");
  const more = await list("public", published.continueCursor);
  expect([...published.page, ...more.page]).toEqual([...first.page, ...last.page.slice(0, -1)]);
  expect(more.isDone).toBe(true);

  for (const title of ["L’aube", "Le matin", "Le soir", "La nuit"]) {
    await thomas.mutation(api.comicSeries.create, { title, description: "" });
  }
  const firstSeries = await thomas.query(api.comicSeries.listMine, { paginationOpts: { cursor: null, numItems: 12 } });
  expect(firstSeries.page).toHaveLength(12);
  expect(firstSeries.isDone).toBe(false);
  expect(await thomas.query(api.comicCreations.countMine, {})).toEqual({
    projects: { all: 15, public: 14, private: 1 }, series: 13,
  });
  expect(await t.withIdentity({ subject: "reader" }).query(api.comicCreations.countMine, {})).toEqual({
    projects: { all: 0, public: 0, private: 0 }, series: 0,
  });
  expect(await t.query(api.comicCreations.countMine, {})).toBeNull();
});

test("un lecteur peut aimer, commenter et recevoir le chapitre suivant d’une série importée", async () => {
  const { t, files } = await setup();
  const { creatorId } = await t.mutation(collection.publish, { ...owner, files });
  const reader = t.withIdentity({ subject: "reader", name: "Camille" });
  const { _id: seriesId } = await reader.query(api.comicSeries.get, { seriesId: "neon-rush" });
  const { page: chapters } = await reader.query(api.comicSeries.chapters, { seriesId, paginationOpts });
  expect(chapters.map((p) => p.series.chapter)).toEqual([1, 2]);
  const publicationId = chapters[0]._id;
  await reader.mutation(api.comicInteractions.likePublication, { publicationId, liked: true });
  await reader.mutation(api.comicInteractions.comment, { publicationId, body: "Quelle panne !" });
  await reader.mutation(api.comicInteractions.likeSeries, { seriesId, liked: true });
  await reader.mutation(api.comicInteractions.followSeries, { seriesId, following: true });
  const followed = await t.query(api.comicSeries.list, { sort: "suivies", paginationOpts });
  expect(followed.page[0]).toMatchObject({ _id: seriesId, likeCount: 1 });
  const first = await reader.query(api.comicPublications.get, { publicationId: "neon-rush-1" });
  expect(first).toMatchObject({
    _id: publicationId, likeCount: 1, commentCount: 1, series: { follows: 1 },
    viewer: { liked: true, followedSeries: true, own: false },
  });
  expect(first.nextChapter._id).toBe(chapters[1]._id);
  const comments = await reader.query(api.comicInteractions.listComments, { publicationId, paginationOpts });
  expect(comments.page[0]).toMatchObject({ authorName: "Camille", body: "Quelle panne !" });
  expect(await reader.query(api.comicSeries.get, { seriesId })).toMatchObject({ likeCount: 1, viewer: { liked: true } });

  const next = await t.run((ctx) => ctx.db.insert("publications", {
    creatorId, seriesId, chapter: 3, title: "La suite", description: "",
    pages: [files["neon-rush-2.webp"]], likeCount: 0, commentCount: 0,
  }));
  await t.mutation(internal.comicNotifications.deliver, { publicationId: next, source: "series", cursor: null });
  const notifications = await reader.query(api.comicNotifications.listMine, { paginationOpts });
  expect(notifications.page.map((n) => n.publicationId)).toEqual([next]);
});

const account = { ownerId: "artist", expectedName: "Vince" };
const sequences = Object.fromEntries(webtoonSamples.map(({ slug }) => [slug, [
  { height: 2400, gapAfter: 80, alt: "Première scène" }, { height: 830, gapAfter: 0, alt: "Fin" },
]]));

test("les quatre chapitres webtoon ont chacun un projet et appartiennent aux trois séries du compte vérifié", async () => {
  const { t, files } = await setup(account, edition(sequences).filenames);
  const args = { ...account, sequences };
  await expect(t.mutation(collection.prepare, { ...args, expectedName: "Autre" })).rejects.toThrow("compte");
  await expect(t.mutation(collection.publish, { ...args, files: {} })).rejects.toThrow("Fichier invalide");
  const result = await t.mutation(collection.publish, { ...args, files });
  expect(result).toMatchObject({ imported: true, series: 3, publications: 4 });
  expect(await t.mutation(collection.prepare, args)).toEqual({ imported: true, uploads: [] });
  expect(await t.mutation(collection.publish, { ...args, files })).toEqual({ imported: false });

  expect(await t.query(api.comicPublications.creator, { creatorId: result.creatorId })).toMatchObject({
    name: account.expectedName, seriesCount: 3, chapterCount: 4,
  });
  const artist = t.withIdentity({ subject: account.ownerId, name: account.expectedName });
  const filter = { webtoon: true, paginationOpts };
  const { page: projects } = await artist.query(api.comicProjects.listMine, filter);
  const { page: albums } = await t.query(api.comicSeries.list, filter);
  expect(albums).toHaveLength(3);
  expect(projects).toHaveLength(4);
  expect((await t.query(api.comicPublications.list, { ...filter, webtoon: false })).page).toHaveLength(0);
  for (const { slug, title, seriesSlug, chapter: number = 1 } of webtoonSamples) {
    const first = webtoonSamples.find((item) => item.slug === (seriesSlug ?? slug));
    const album = albums.find((item) => item.title === first.title);
    const chapterCount = first.slug === "pas-une-miette" ? 2 : 1;
    expect(album).toMatchObject({ webtoon: true, chapterCount, creator: { _id: result.creatorId, name: "Vince" } });
    const chapter = await artist.query(api.comicPublications.get, { publicationId: slug });
    expect(chapter).toMatchObject({
      title, webtoon: true, series: { _id: album._id, chapter: number }, creator: album.creator, viewer: { own: true },
    });
    expect(chapter.pages.map((page) => page.height)).toEqual([1240, 1240, 830]);
    expect(projects.find((p) => p.publicationId === chapter._id)).toMatchObject({ pageCount: 2, webtoon: true });
  }
});

const initial = { ...sequences };
delete initial["pas-une-miette-2"];

test("un nouvel import ajoute seulement la suite et conserve les liens de lecture du premier chapitre", async () => {
  const { t, files, info } = await setup(account, edition(sequences).filenames);
  const firstImport = await t.mutation(collection.publish, { ...account, sequences: initial, files });
  expect(firstImport).toMatchObject({ series: 3, publications: 3 });

  const get = (publicationId) => t.query(api.comicPublications.get, { publicationId });
  const first = await get("pas-une-miette");
  const seriesId = first.series._id;
  const before = await t.run((ctx) => ctx.db.get(seriesId));
  const args = { ...account, sequences };
  const { uploads } = await t.mutation(collection.prepare, { ...args, info });
  const additions = Object.fromEntries(uploads.map(({ name }) => [name, files[name]]));
  const previous = new Set(edition(initial).filenames);
  expect(Object.keys(additions)).toEqual(edition(sequences).filenames.filter((name) => !previous.has(name)));
  expect(await t.mutation(collection.publish, { ...args, files: additions })).toMatchObject({
    creatorId: firstImport.creatorId, series: 0, publications: 1,
  });
  const next = await get("pas-une-miette-2");
  expect(next).toMatchObject({
    title: "La règle du jeu", series: { _id: seriesId, chapter: 2 },
    previousChapter: { _id: first._id }, nextChapter: null,
  });
  expect(await get(first._id)).toMatchObject({ nextChapter: { _id: next._id } });
  expect(await t.run((ctx) => ctx.db.get(seriesId))).toMatchObject({ chapterCount: 2, cover: before.cover });
  expect(await t.mutation(collection.publish, { ...args, files: {} })).toEqual({ imported: false });
});

test("l’import refuse le numéro pris entre la préparation et la publication du chapitre", async () => {
  const { t, files, info } = await setup(account, edition(sequences).filenames);
  await t.mutation(collection.publish, { ...account, sequences: initial, files });
  const args = { ...account, sequences };
  expect((await t.mutation(collection.prepare, { ...args, info })).imported).toBe(false);
  const first = await t.query(api.comicPublications.get, { publicationId: "pas-une-miette" });
  await t.run((ctx) => ctx.db.patch(first.series._id, { chapterCount: 2 }));
  await expect(t.mutation(collection.publish, { ...args, files })).rejects.toThrow("Collection");
  expect(await t.query(api.comicPublications.get, { publicationId: "pas-une-miette-2" })).toBeNull();
});
