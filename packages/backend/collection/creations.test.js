import { seedFile } from "../testing/objects";
import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { maxThumbnailSize } from "../comic-file";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { fakeBucket, origin } from "../testing/bucket";
import { createConvexTest } from "../testing/convex";

beforeEach(() => {
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject };
  });
});

afterEach(() => mock.restore());

function setup() {
  const t = createConvexTest({
    "./comicCreations.ts": () => import("../convex/comicCreations"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
  return { t, alice: t.withIdentity({ subject: "alice" }), bob: t.withIdentity({ subject: "bob" }) };
}

async function save(t, revision, content) {
  const original = await t.run((ctx) => seedFile(ctx, new Blob([content])));
  return t.mutation(internal.comicProjects.store, {
    original, ownerId: "alice", draftKey: "draft", title: "Test", pageCount: 1, revision,
  });
}

test("les miniatures sont privées, idempotentes et liées à une seule révision du brouillon", async () => {
  const { t, alice, bob } = setup();
  const { project } = await save(t, 0, "première version");
  const ref = { projectId: project._id, revision: project.revision };
  const upload = (client, image) => client.mutation(api.comicProjects.saveThumbnail, { ...ref, image });
  const image = new Uint8Array([255, 216, 255, 0, 255, 217]).buffer;
  expect(project.hasThumbnail).toBe(false);
  await expect(upload(t, image)).rejects.toThrow("Connectez-vous");
  await expect(upload(bob, image)).rejects.toThrow("introuvable");
  await expect(upload(alice, new ArrayBuffer(4))).rejects.toThrow("JPEG");
  const tooBig = new Uint8Array(maxThumbnailSize + 1);
  tooBig.set(new Uint8Array(image));
  await expect(upload(alice, tooBig.buffer)).rejects.toThrow("volumineuse");
  spyOn(globalThis, "fetch").mockImplementation(fakeBucket());
  const jobs = [];
  spyOn(globalThis, "setTimeout").mockImplementation(fn => jobs.push(fn));
  await upload(alice, image);
  await jobs.shift()();
  await upload(alice, image);
  const old = await t.run((ctx) => ctx.db.get(project._id));
  expect(await t.run((ctx) => ctx.db.query("r2Files").collect())).toHaveLength(2);
  expect(await t.action(api.comicProjects.getThumbnail, ref)).toBeNull();
  expect(await bob.action(api.comicProjects.getThumbnail, ref)).toBeNull();
  const url = await alice.action(api.comicProjects.getThumbnail, ref);
  expect(url.startsWith(origin)).toBe(true);
  expect(await (await fetch(url)).arrayBuffer()).toEqual(image);
  expect(await alice.action(api.comicProjects.getThumbnail, { ...ref, revision: 2 })).toBeNull();
  const summary = await alice.query(api.comicProjects.getMine, { projectId: project._id });
  expect(summary.hasThumbnail).toBe(true);
  expect(summary.thumbnail).toBeUndefined();
  expect((await save(t, 1, "première version")).project.hasThumbnail).toBe(true);
  const updated = await save(t, 1, "deuxième version");
  expect(updated.project).toMatchObject({ revision: 2, hasThumbnail: false });
  expect(await t.run((ctx) => ctx.db.get(old.thumbnail))).toBeNull();
  await upload(alice, image);
  expect((await t.run((ctx) => ctx.db.get(project._id))).thumbnail).toBeUndefined();
  expect(await alice.query(api.comicCreations.countMine)).toEqual({
    projects: { all: 1, public: 0, private: 1 }, series: 0,
  });
});

test("l’initialisation par lots des compteurs conserve les ajouts concurrents et isole les comptes", async () => {
  const queue = [];
  spyOn(globalThis, "setTimeout").mockImplementation((fn) => queue.push(fn));
  const { t, alice, bob } = setup();
  const first = await t.run(async (ctx) => {
    const original = await seedFile(ctx, new Blob(["archive"]));
    const creatorId = await ctx.db.insert("creators", { userId: "alice", name: "Alice" });
    const publicationId = await ctx.db.insert("publications", {
      creatorId, title: "Test", description: "", pages: [original], likeCount: 0, commentCount: 0,
    });
    let first;
    for (let i = 0; i < 260; i++) {
      const id = await ctx.db.insert("comicProjects", {
        ownerId: "alice", draftKey: String(i), title: "Test", original, revision: 1, updatedAt: i, pageCount: 1,
        publicationId: i === 0 ? publicationId : undefined,
      });
      if (i === 0) first = id;
    }
    await ctx.db.insert("series", {
      ownerId: "alice", title: "Ancienne série", description: "", chapterCount: 0, likeCount: 0,
    });
    return first;
  });
  const counts = () => alice.query(api.comicCreations.countMine);
  expect(await counts()).toEqual({ needsInitialization: true });
  await bob.mutation(api.comicCreations.initializeMine);
  expect(await counts()).toEqual({ needsInitialization: true });
  await alice.mutation(api.comicCreations.initializeMine);
  expect(await counts()).toBeNull();
  await alice.mutation(api.comicProjects.setPublished, { projectId: first, published: false });
  await alice.mutation(api.comicSeries.create, { title: "Nouvelle série", description: "" });
  expect(queue).toHaveLength(1);
  while (queue.length) await queue.shift()();
  const total = { projects: { all: 260, public: 0, private: 260 }, series: 2 };
  expect(await counts()).toEqual(total);
  await alice.mutation(api.comicCreations.initializeMine);
  await t.mutation(internal.comicCreations.backfill, { ownerId: "alice" });
  expect(await counts()).toEqual(total);
  expect((await bob.query(api.comicCreations.countMine)).projects.all).toBe(0);
});
