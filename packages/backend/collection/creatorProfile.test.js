import { seedFile, publicUrl } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import sharp from "sharp";
import { api, components, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { saveAvatar } from "../convex/comics/avatars";
import { avatarImage } from "../convex/comics/avatarWorker";
import { ensureCreator } from "../convex/comics/shared";
import { thumbnailBytes } from "../convex/comics/thumbnailWorker";
import { syncCreatorSearch } from "../convex/comics/visibility";
import { r2 } from "../convex/r2";
import { createConvexTest } from "../testing/convex";

const github = "https://avatars.githubusercontent.com/u/123";
const google = "https://lh3.googleusercontent.com/a/portrait";
const avatars = internal.comics.avatars;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  mock.restore();
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function setup(image, legacy = false) {
  const t = createConvexTest({
    "./auth.ts": () => import("../convex/auth"),
    "./comicSearch.ts": () => import("../convex/comicSearch"),
    "./comics/avatars.ts": () => import("../convex/comics/avatars"),
    "./comics/avatarWorker.ts": () => import("../convex/comics/avatarWorker"),
  });
  const name = "Léa";
  const { userId, creatorId } = await t.run(async (ctx) => {
    const user = await ctx.runMutation(components.betterAuth.adapter.create, {
      input: { model: "user", data: {
        name, image, email: "lea@example.org", emailVerified: true, createdAt: 1, updatedAt: 1,
      } },
    });
    const userId = user._id;
    const creatorId = legacy
      ? await ctx.db.insert("creators", { userId, name, searchText: "lea" })
      : await ensureCreator(ctx, userId, name);
    await ctx.db.insert("publications", {
      creatorId, title: "Dragon", searchText: "dragon", description: "", pages: [], likeCount: 0, commentCount: 0,
    });
    await syncCreatorSearch(ctx, creatorId);
    return { userId, creatorId };
  });
  const where = [{ field: "id", value: userId }];
  const updateProfile = (update) => t.run(async (ctx) => {
    await authComponent.adapter(ctx)({}).update({ model: "user", where, update });
  });
  const update = (image) => updateProfile({ image });
  const remove = () => t.run(async (ctx) => {
    await authComponent.adapter(ctx)({}).delete({ model: "user", where });
  });
  const search = async () => (await t.query(api.comicSearch.suggestions, { text: "lea" })).creators[0].avatar;
  const source = () => t.query(avatars.source, { creatorId });
  const save = (image, bytes) => t.run(async (ctx) => {
    const file = await seedFile(ctx, new Blob([bytes], { type: "image/webp" }));
    const saved = await saveAvatar(ctx, { creatorId, image, file });
    if (!saved) await ctx.db.delete(file);
    return saved;
  });
  const stored = () => t.run(async (ctx) => (await ctx.db.get(creatorId)).searchAvatar);
  const jobs = () => t.run(async (ctx) => {
    const pending = await ctx.db.system.query("_scheduled_functions").collect();
    return pending.filter((job) => job.name === "comics/avatarWorker:generate").map((job) => job.args[0]);
  });
  return { t, userId, creatorId, updateProfile, update, remove, search, source, save, stored, jobs };
}

test("le nouveau nom apparaît aussitôt dans la recherche et conserve le profil du créateur", async () => {
  const { t, creatorId, userId, updateProfile, save, jobs } = await setup(github);
  await save(github, new ArrayBuffer(4));
  await t.run((ctx) => ctx.db.patch(creatorId, { bio: "Illustratrice" }));
  const profile = () => t.run((ctx) => ctx.db.get(creatorId));
  const search = async (text) => (await t.query(api.comicSearch.suggestions, { text })).creators;
  const before = await profile();
  const [original] = await search("lea");

  await updateProfile({ name: "  Éloïse Cœur  " });
  expect(await profile()).toEqual({ ...before, name: "Éloïse Cœur", searchText: "eloise coeur" });
  expect(await search("lea")).toEqual([]);
  expect(await search("eloise coeur")).toEqual([{ ...original, name: "Éloïse Cœur" }]);
  expect(await jobs()).toHaveLength(1);

  // Une publication commencée avant le changement ne doit pas rétablir l’ancien nom.
  await t.run((ctx) => ensureCreator(ctx, userId, "Léa"));
  expect((await profile()).name).toBe("Éloïse Cœur");
});

test("un changement simultané du nom et de la photo conserve les deux modifications", async () => {
  const { t, creatorId, updateProfile, source, jobs } = await setup(null);
  await updateProfile({ name: "Anaïs", image: google });
  const creator = await t.run((ctx) => ctx.db.get(creatorId));
  expect(creator).toMatchObject({ name: "Anaïs", searchText: "anais" });
  expect(await source()).toEqual({ image: google, url: google });
  expect(await jobs()).toEqual([{ creatorId }]);
});

test("renommer un lecteur ne crée pas de profil public", async () => {
  const t = createConvexTest({ "./auth.ts": () => import("../convex/auth") });
  const userId = await t.run(async (ctx) => {
    const adapter = authComponent.adapter(ctx)({});
    const user = await adapter.create({ model: "user", data: {
      name: "Léa", email: "reader@example.org", emailVerified: true, createdAt: new Date(), updatedAt: new Date(),
    } });
    await adapter.update({ model: "user", where: [{ field: "id", value: user.id }], update: { name: "Amélie" } });
    return user.id;
  });
  expect(await t.run((ctx) => ctx.db.query("creators").first())).toBeNull();
  const creatorId = await t.run((ctx) => ensureCreator(ctx, userId, "Léa"));
  expect(await t.run((ctx) => ctx.db.get(creatorId))).toMatchObject({ name: "Amélie", searchText: "amelie" });
});

test("l’avatar de recherche suit les changements de photo et la suppression du compte", async () => {
  const { t, userId, creatorId, update, remove, search, source, save, stored, jobs } = await setup(github);
  expect(await jobs()).toEqual([{ creatorId }]);
  expect(await source()).toEqual({ image: github, url: github });
  const photo = Bun.file(new URL("./images/neon-rush.webp", import.meta.url));
  const bytes = await thumbnailBytes(photo, "avatar");
  expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: 112, height: 112 });
  expect(bytes.byteLength).toBeLessThan(photo.size);
  expect(await save(github, bytes)).toBe(true);
  const original = await stored();
  const getUser = spyOn(authComponent, "getAnyUserById");
  expect(await search()).toBe(await t.run((ctx) => publicUrl(ctx, original)));
  expect(getUser).not.toHaveBeenCalled();

  const key = `avatars/${userId}/photo`;
  await update(key);
  expect(await jobs()).toHaveLength(2);
  expect(await t.run((ctx) => ctx.db.get(original))).toBeNull();
  spyOn(r2, "getUrl").mockResolvedValue("https://example.org/signed");
  expect(await source()).toEqual({ image: key, url: "https://example.org/signed" });
  expect(await save(github, bytes)).toBe(false);
  expect(await save(key, bytes)).toBe(true);
  const current = await stored();
  await remove();
  expect(await t.run((ctx) => ctx.db.get(current))).toBeNull();
  expect(await search()).toBeNull();
});

test("la reprise planifie la miniature des créateurs existants avec une photo", async () => {
  const { t, creatorId, jobs } = await setup(google, true);
  expect(await jobs()).toEqual([]);
  expect(await t.mutation(avatars.backfill, {})).toEqual({ scheduled: 1, hasMore: false });
  expect(await jobs()).toEqual([{ creatorId }]);
});

test("la reprise traite aussi les profils sans photo et ignore les miniatures déjà créées", async () => {
  const { t, update, search, source, stored, save } = await setup(null, true);
  expect(await t.mutation(avatars.backfill, {})).toEqual({ scheduled: 0, hasMore: false });
  expect(await stored()).toBeNull();
  expect(await search()).toBeNull();
  await update(google);
  expect(await source()).toEqual({ image: google, url: google });
  expect(await search()).toBe(google);
  await save(google, new ArrayBuffer(4));
  expect((await t.mutation(avatars.backfill, {})).scheduled).toBe(0);
  await update(null);
  expect(await stored()).toBeNull();
});

test("le traitement serveur ignore les clés étrangères et les URL hors des hébergeurs autorisés", async () => {
  const { t, update, source } = await setup("avatars/another/photo");
  for (const image of ["https://example.org/1", "http://avatars.githubusercontent.com/u/1", "https://lh3.googleusercontent.com.example.org/2"]) {
    await update(image);
    expect(await source()).toBeNull();
  }
  expect(await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).toEqual([]);
});

test("le téléchargement des photos limite la taille et refuse les redirections", async () => {
  const request = spyOn(globalThis, "fetch").mockResolvedValue(new Response(new Uint8Array(5 * 1024 * 1024 + 1), {
    headers: { "content-type": "image/png" },
  }));
  await expect(avatarImage(github)).rejects.toThrow("5 Mio");
  expect(request.mock.calls[0][1].redirect).toBe("error");
});


test("une ancienne URL de stockage ne peut pas servir de photo de profil", async () => {
  const { search, source } = await setup("https://example.convex.cloud/api/storage/ancienne-photo");
  expect(await search()).toBeNull();
  expect(await source()).toBeNull();
});
