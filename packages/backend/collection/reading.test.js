import { afterEach, expect, jest, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { createConvexTest } from "../testing/convex";

afterEach(() => mock.restore());

async function setup() {
  const t = createConvexTest({
    "./auth.ts": () => import("../convex/auth"),
    "./comicReading.ts": () => import("../convex/comicReading"),
  });
  const viewer = spyOn(authComponent, "safeGetAuthUser").mockResolvedValue({ _id: "alice" });
  const ids = await t.run(async (ctx) => {
    const page = await ctx.storage.store(new Blob(["planche"]));
    const creatorId = await ctx.db.insert("creators", { userId: "auteur", name: "Camille" });
    const series = await ctx.db.insert("series", {
      ownerId: "auteur", title: "L’envol", description: "", chapterCount: 2, likeCount: 0,
    });
    const chapter = { title: "Ciel", creatorId, description: "", pages: [page, page], likeCount: 0, commentCount: 0 };
    const first = await ctx.db.insert("publications", { ...chapter, seriesId: series, chapter: 1 });
    const second = await ctx.db.insert("publications", { ...chapter, seriesId: series, chapter: 2 });
    const standalone = await ctx.db.insert("publications", chapter);
    return { series, first, second, standalone };
  });
  return {
    ...ids, t, viewer,
    read: (targetId) => t.query(api.comicReading.get, { targetId }),
    mode: (mode, expectedUserId = "alice") => t.mutation(api.comicReading.setMode, { expectedUserId, mode }),
    save: (progress, expectedUserId = "alice") => t.mutation(api.comicReading.save, { expectedUserId, progress }),
  };
}

const position = { index: 1, mode: "scroll", x: 0.6, y: -0.12, zoom: 150 };

test("un seul marque-page par série, un par publication indépendante et un mode pour le compte", async () => {
  const { read, save, mode, series, first, second, standalone } = await setup();
  expect(await read(series)).toEqual({ userId: "alice", mode: null, progress: null });
  await mode("scroll");
  await save({ ...position, publicationId: first });
  const progress = { ...position, publicationId: second };
  await save(progress);
  expect(await read(series)).toEqual({ userId: "alice", mode: "scroll", progress });
  expect((await read(first)).progress).toBeNull();
  await mode("spread");
  const other = { ...position, mode: "page", publicationId: standalone };
  await save(other);
  expect(await read(standalone)).toEqual({ userId: "alice", mode: "spread", progress: other });
  expect(await read(series)).toEqual({ userId: "alice", mode: "spread", progress });
});

test("les sessions et l’effacement d’un compte sont isolés", async () => {
  const { t, read, save, mode, viewer, series, first, second } = await setup();
  const progress = { ...position, publicationId: first };
  await save(progress);
  await mode("spread");
  viewer.mockResolvedValue(null);
  expect(await read(series)).toBeNull();
  await expect(save(progress)).rejects.toThrow("Connectez-vous");
  await expect(mode("page")).rejects.toThrow("Connectez-vous");

  viewer.mockResolvedValue({ _id: "bob" });
  expect(await read(series)).toEqual({ userId: "bob", mode: null, progress: null });
  await expect(save(progress)).rejects.toThrow("session");
  await expect(mode("scroll")).rejects.toThrow("session");
  const other = { ...position, publicationId: second };
  await save(other, "bob");
  await mode("scroll", "bob");
  await t.mutation(internal.comicReading.removeUser, { userId: "alice" });
  expect(await read(series)).toEqual({ userId: "bob", mode: "scroll", progress: other });
  viewer.mockResolvedValue({ _id: "alice" });
  expect(await read(series)).toEqual({ userId: "alice", mode: null, progress: null });
});

test("la reprise ignore les chapitres retirés et refuse les positions impossibles", async () => {
  const { t, read, save, series, first } = await setup();
  const progress = { ...position, publicationId: first };
  for (const invalid of [{ index: 2 }, { index: 0.5 }, { zoom: 301 }, { x: -0.5 }, { y: Infinity }]) {
    await expect(save({ ...progress, ...invalid })).rejects.toThrow("Position");
  }
  await save(progress);
  await t.run((ctx) => ctx.db.patch(first, { isPrivate: true }));
  expect((await read(series)).progress).toBeNull();
  await expect(save(progress)).rejects.toThrow("introuvable");
  await t.run((ctx) => ctx.db.delete(first));
  expect((await read(series)).progress).toBeNull();
});

test("la suppression du compte Better Auth déclenche le nettoyage des lectures", async () => {
  jest.useFakeTimers();
  try {
    const { t, save, mode, viewer, first } = await setup();
    const userId = await t.run(async (ctx) => {
      const user = await authComponent.adapter(ctx)({}).create({ model: "user", data: {
        name: "Anne", email: "anne@example.org", emailVerified: true, createdAt: new Date(), updatedAt: new Date(),
      } });
      return user.id;
    });
    viewer.mockResolvedValue({ _id: userId });
    await save({ ...position, publicationId: first }, userId);
    await mode("scroll", userId);
    await t.run((ctx) => authComponent.adapter(ctx)({}).delete({
      model: "user", where: [{ field: "id", value: userId }],
    }));
    const cleanup = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").first());
    expect(cleanup).toMatchObject({ name: "comicReading:removeUser", args: [{ userId }] });
  } finally {
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
