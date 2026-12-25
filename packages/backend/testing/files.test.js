import { afterAll, beforeAll, afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import * as env from "../convex/env";
import { authComponent } from "../convex/auth";
import { maxManifestSize } from "../comic-file";
import { sha256 } from "../storage/signature";
import { fileUrl } from "../convex/files/storage";
import { folders } from "../convex/files/paths";
import { organize } from "../convex/files/organize";
import { createConvexTest } from "./convex";
import { fakeBucket, origin, secret } from "./bucket";

const originalEnv = { ...env };
beforeAll(() => { mock.module("../convex/env", () => ({ ...originalEnv, SITE_URL: origin, BETTER_AUTH_URL: origin })); });
afterAll(() => mock.module("../convex/env", () => originalEnv));

const old = { FILES_URL: process.env.FILES_URL, FILES_SECRET: process.env.FILES_SECRET };
const draftKey = "10bf210f-d555-4a14-9e7e-54f192b120e3";
const jpeg = new Blob([new Uint8Array([255, 216, 255, 1, 2, 3])], { type: "image/jpeg" });
beforeEach(() => {
  jest.useFakeTimers();
  process.env.FILES_URL = origin;
  process.env.FILES_SECRET = secret;
  const bucket = fakeBucket();
  spyOn(globalThis, "fetch").mockImplementation(bucket);
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Test" };
  });
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
  for (const [k,v] of Object.entries(old)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function setup() {
  const t = createConvexTest({
    "./http.ts": () => import("../convex/http"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comics/thumbnails.ts": () => import("../convex/comics/thumbnails"),
    "./comics/versions.ts": () => import("../convex/comics/versions"),
    "./agent/files.ts": () => import("../convex/agent/files"),
    "./files/uploads.ts": () => import("../convex/files/uploads"),
    "./files/storage.ts": () => import("../convex/files/storage"),
  });
  return { t, alice: t.withIdentity({ subject: "alice" }), bob: t.withIdentity({ subject: "bob" }) };
}

async function upload(user, blob, purpose, draftKey) {
  const info = { sha256: await sha256(blob), size: blob.size, contentType: blob.type };
  const response = await user.fetch("/comics/upload", {
    method: "POST", body: JSON.stringify({ purpose, files: [info], draftKey }),
  });
  expect(response.status).toBe(200);
  const { uploads: [ticket] } = await response.json();
  const result = await fetch(ticket.url, { method: "PUT", body: blob, headers: { "Content-Length": String(blob.size) } });
  expect(result.status).toBe(201);
  return ticket.id;
}

test("un dépôt IA est personnel, à usage unique et ne crée aucun fichier Convex", async () => {
  const { t, alice, bob } = setup();
  const id = await upload(alice, jpeg, "agent");
  expect((await t.run(ctx => ctx.db.get(id))).key).toStartWith("agent/alice/");
  const path = "/comics/agent?draftKey=" + draftKey;
  const commit = client => client.fetch(path + "&upload=" + id, { method: "POST" });
  expect((await commit(bob)).status).toBe(400);
  const file = (await (await commit(alice)).json()).id;
  expect(file).toBeTruthy();
  expect((await commit(alice)).status).toBe(400);
  const read = client => client.fetch(path + "&fileId=" + file);
  expect((await read(bob)).status).toBe(404);
  const url = (await read(alice)).headers.get("location");
  expect(url.startsWith(origin)).toBe(true);
  expect(await (await fetch(url)).arrayBuffer()).toEqual(await jpeg.arrayBuffer());
  expect(await t.run(ctx => ctx.db.system.query("_storage").collect())).toHaveLength(0);
});

test("une copie interrompue garde la source lisible et peut être relancée", async () => {
  const { t, alice } = setup();
  const id = await upload(alice, jpeg, "publication");
  await t.mutation(internal.files.uploads.consume, { ownerId: "alice", purpose: "publication", ids: [id] });
  const dir = folders.publication("chapter");
  await t.run(ctx => organize(ctx, id, dir));
  const before = await t.run(ctx => ctx.db.get(id));
  expect(before.destination).toStartWith(dir + "/");
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
  await t.action(internal.files.organize.move, { id });
  expect(await t.run(ctx => ctx.db.get(id))).toEqual(before);
  const url = await t.run(ctx => fileUrl(ctx, id, true));
  expect(await (await fetch(url)).arrayBuffer()).toEqual(await jpeg.arrayBuffer());
  await t.action(internal.files.organize.move, { id });
  expect((await t.run(ctx => ctx.db.get(id))).key).toBe(before.destination);
  await t.action(internal.files.storage.erase, { key: before.key });
  expect(await (await fetch(url)).arrayBuffer()).toEqual(await jpeg.arrayBuffer());
  const calls = fetch.mock.calls.length;
  await t.action(internal.files.organize.move, { id });
  expect(fetch.mock.calls).toHaveLength(calls);
});

async function saveDraft(alice) {
  const manifest = JSON.stringify({ version: 1, comic: { title: "Test", pages: [{}] }, assets: [] });
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, manifest.length);
  const archive = new Blob([length.buffer, manifest], { type: "application/octet-stream" });
  const id = await upload(alice, archive, "draft");
  const saved = await alice.fetch("/comics/draft?draftKey=" + draftKey + "&revision=0&upload=" + id, { method: "POST" });
  expect(saved.status).toBe(200);
  return { archive, id, project: await saved.json() };
}

function draftWithImage(size, declaredSize = size) {
  const image = new Uint8Array(size);
  const manifest = new Blob([JSON.stringify({
    version: 1, comic: { title: "L’été", pages: [{}] }, assets: [{ type: "image/png", size: declaredSize }],
  })]);
  const header = new DataView(new ArrayBuffer(4));
  header.setUint32(0, manifest.size);
  return {
    size: manifest.size,
    blob: new Blob([header.buffer, manifest, image], { type: "application/octet-stream" }),
  };
}

for (const hint of [true, false]) {
  test("validation du manifeste sans transférer les images " + (hint ? "avec indication" : "sans indication"), async () => {
    const { alice } = setup();
    const { blob, size } = draftWithImage(maxManifestSize + 100);
    const id = await upload(alice, blob, "draft", draftKey);
    const url = "/comics/draft?draftKey=" + draftKey + "&revision=0&upload=" + id;
    const response = await alice.fetch(url + (hint ? "&manifestSize=" + size : ""), { method: "POST" });
    expect(response.status).toBe(200);
    expect((await response.json()).title).toBe("L’été");
    const reads = fetch.mock.calls.filter(([, options]) => options.method === "GET");
    expect(reads.map(([url]) => Number(new URL(url).searchParams.get("prefix"))))
      .toEqual(hint ? [size + 4] : [4, size + 4]);
  });
}

test("une longueur falsifiée ou une archive tronquée est refusée et la réservation est retirée", async () => {
  const { t, alice } = setup();
  const { blob, size } = draftWithImage(24);
  const reject = async (archive, hint) => {
    const id = await upload(alice, archive, "draft", draftKey);
    const url = "/comics/draft?draftKey=" + draftKey + "&revision=0&upload=" + id + "&manifestSize=" + hint;
    expect((await alice.fetch(url, { method: "POST" })).status).toBe(400);
    expect(await t.run(ctx => ctx.db.get(id))).toBeNull();
  };
  await reject(blob, size - 1);
  await reject(blob, size + 1);
  const truncated = draftWithImage(24, 25);
  await reject(truncated.blob, truncated.size);
  expect(await t.run(ctx => ctx.db.query("comicProjects").first())).toBeNull();
});

test("les longueurs impossibles sont refusées avant la lecture R2", async () => {
  const { alice } = setup();
  const { blob } = draftWithImage(maxManifestSize + 100);
  for (const hint of ["NaN", "1.5", "0", String(maxManifestSize + 1)]) {
    const id = await upload(alice, blob, "draft", draftKey);
    const url = "/comics/draft?draftKey=" + draftKey + "&revision=0&upload=" + id + "&manifestSize=" + hint;
    expect((await alice.fetch(url, { method: "POST" })).status).toBe(400);
  }
  expect(fetch.mock.calls.every(([, options]) => options.method === "PUT")).toBe(true);
});

test("enregistrer et publier en direct conserve le brouillon privé et expose la page du lecteur", async () => {
  const { t, alice, bob } = setup();
  const { archive, id, project } = await saveDraft(alice);
  const args = "?projectId=" + project._id + "&revision=1";
  expect((await bob.fetch("/comics/draft" + args)).status).toBe(404);
  const src = (await alice.fetch("/comics/draft" + args)).headers.get("location");
  expect(new URL(src).pathname).toStartWith("/" + folders.project("alice", project._id) + "/");
  expect(new URL(src).searchParams.get("from")).toStartWith("staging/");
  expect(await (await fetch(src)).arrayBuffer()).toEqual(await archive.arrayBuffer());
  await t.action(internal.files.organize.move, { id });
  const stored = await t.run(ctx => ctx.db.get(id));
  expect(stored.key).toBe(new URL(src).pathname.slice(1));
  expect(stored.destination).toBeUndefined();
  expect(await (await fetch(src)).arrayBuffer()).toEqual(await archive.arrayBuffer());
  const form = new FormData();
  const firstPage = await upload(alice, jpeg, "publication", draftKey);
  form.set("upload", firstPage);
  form.set("chapterTitle", "  En pleine mer  ");
  const published = await alice.fetch("/comics/publication" + args, { method: "POST", body: form });
  expect(published.status).toBe(200);
  const { publicationId } = await published.json();
  const page = await t.query(api.comicPublications.get, { publicationId });
  expect(page.title).toBe("En pleine mer");
  expect((await t.run(ctx => ctx.db.get(project._id))).title).toBe(project.title);
  expect(new URL(page.pages[0]).pathname).toStartWith("/" + folders.publication(publicationId) + "/");
  await t.action(internal.files.organize.move, { id: firstPage });
  expect((await t.run(ctx => ctx.db.get(firstPage))).key).toStartWith(folders.publication(publicationId) + "/");
  expect(await (await fetch(page.pages[0])).arrayBuffer()).toEqual(await jpeg.arrayBuffer());
  const next = await upload(alice, archive, "draft", draftKey);
  expect((await t.run(ctx => ctx.db.get(next))).key).toStartWith(folders.project("alice", project._id) + "/");
  const other = crypto.randomUUID();
  const wrong = await alice.fetch("/comics/draft?draftKey=" + other + "&revision=0&upload=" + next, { method: "POST" });
  expect(wrong.status).toBe(400);
  const update = await upload(alice, jpeg, "publication", draftKey);
  expect((await t.run(ctx => ctx.db.get(update))).key).toStartWith(folders.publication(publicationId) + "/");
  expect(await t.run(ctx => ctx.db.system.query("_storage").collect())).toHaveLength(0);
});

test("seul le propriétaire peut obtenir la miniature R2 de la révision actuelle", async () => {
  const { t, alice, bob } = setup();
  const { project } = await saveDraft(alice);
  const ref = { projectId: project._id, revision: project.revision };
  expect(project.hasThumbnail).toBe(false);
  const id = await upload(alice, jpeg, "thumbnail");
  expect((await t.run(ctx => ctx.db.get(id))).key).toStartWith("thumbnails/projects/");
  await t.action(internal.comicProjects.uploadThumbnail, { ...ref, image: id, ownerId: "alice" });
  expect((await alice.query(api.comicProjects.getMine, { projectId: project._id })).hasThumbnail).toBe(true);
  expect(await bob.action(api.comicProjects.getThumbnail, ref)).toBeNull();
  expect(await alice.action(api.comicProjects.getThumbnail, { ...ref, revision: 2 })).toBeNull();
  const signed = await alice.action(api.comicProjects.getThumbnail, ref);
  expect(await (await fetch(signed)).arrayBuffer()).toEqual(await jpeg.arrayBuffer());
});

test("une fausse image JPEG ne peut pas être attachée malgré une empreinte valide", async () => {
  const { t, alice } = setup();
  const id = await upload(alice, new Blob(["invalid"], { type: "image/jpeg" }), "agent");
  const result = await alice.fetch("/comics/agent?draftKey=" + draftKey + "&upload=" + id, { method: "POST" });
  expect(result.status).toBe(400);
  expect(await t.run(ctx => ctx.db.get(id))).toBeNull();
});

test("sans configuration R2, aucun envoi ne bascule sur le stockage Convex", async () => {
  const { t, alice } = setup();
  delete process.env.FILES_URL;
  delete process.env.FILES_SECRET;
  const response = await alice.fetch("/comics/upload", { method: "POST" });
  expect(response.status).toBe(503);
  expect(await t.run(ctx => ctx.db.system.query("_storage").collect())).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
});

test("le schéma et les fonctions de stockage refusent les identifiants hors R2", async () => {
  const { t } = setup();
  const id = await t.run(ctx => ctx.db.insert("creators", { userId: "alice", name: "Alice" }));
  await expect(t.run(ctx => ctx.db.insert("comicProjects", {
    ownerId: "alice", revision: 1, title: "Test", draftKey, original: id, updatedAt: 0, pageCount: 1,
  }))).rejects.toThrow(/r2Files/);
  await expect(t.run(ctx => ctx.db.insert("agentFiles", {
    ownerId: "alice", draftKey, storage: id,
  }))).rejects.toThrow(/r2Files/);
  await expect(t.query(internal.files.storage.resolve, { id })).rejects.toThrow(/r2Files/);
  await expect(t.mutation(internal.files.storage.remove, { ids: [id] })).rejects.toThrow(/r2Files/);
  expect(await t.run(ctx => ctx.db.get(id))).toMatchObject({ name: "Alice" });
  expect(fetch).not.toHaveBeenCalled();
});

test("une réservation R2 en attente ou expirée ne fournit jamais d’URL", async () => {
  const { t, alice } = setup();
  const id = await upload(alice, jpeg, "agent");
  expect(await t.query(internal.files.storage.resolve, { id })).toBeNull();
  await t.mutation(internal.files.uploads.expire, { ids: [id] });
  expect(await t.run(ctx => ctx.db.get(id))).toBeNull();
  expect(await t.query(internal.files.storage.resolve, { id })).toBeNull();
  await t.mutation(internal.files.storage.remove, { ids: [id] });
});
