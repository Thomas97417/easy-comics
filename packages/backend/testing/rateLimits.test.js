import { seedFile } from "./objects";
import { afterAll, afterEach, beforeAll, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { comicFileType } from "../comic-file";
import { api } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import * as env from "../convex/env";
import { rateLimiter } from "../convex/rateLimits";
import { createConvexTest } from "./convex";

const originalEnv = { ...env };
const origin = "http://localhost:3001";
beforeAll(() => {
  mock.module("../convex/env", () => ({ ...originalEnv, SITE_URL: origin, BETTER_AUTH_URL: origin }));
});
afterAll(() => mock.module("../convex/env", () => originalEnv));

beforeEach(() => {
  jest.useFakeTimers();
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Test" };
  });
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
});

function setup() {
  const t = createConvexTest({
    "./http.ts": () => import("../convex/http"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicViews.ts": () => import("../convex/comicViews"),
    "./r2.ts": () => import("../convex/r2"),
  });
  return { t, alice: t.withIdentity({ subject: "alice" }), bob: t.withIdentity({ subject: "bob" }) };
}

function chapter(t) {
  return t.run(async (ctx) => {
    const creatorId = await ctx.db.insert("creators", { userId: "creator", name: "Camille" });
    const page = await seedFile(ctx, new Blob(["page"]));
    return ctx.db.insert("publications", {
      creatorId, title: "Test", description: "", pages: [page], likeCount: 0, commentCount: 0,
    });
  });
}

test("les commentaires partagent un quota par compte, indépendant des réactions et des autres lecteurs", async () => {
  const { t, alice, bob } = setup();
  const first = await chapter(t);
  const second = await chapter(t);
  const comment = (client, publicationId, body = "Bravo !") =>
    client.mutation(api.comicInteractions.comment, { publicationId, body });

  await expect(comment(alice, first, " ")).rejects.toThrow("commentaire");
  await comment(alice, first);
  await comment(alice, second);
  await comment(alice, first);
  await expect(comment(alice, first)).rejects.toThrow("RateLimited");
  expect((await t.run((ctx) => ctx.db.get(first))).commentCount).toBe(2);
  await alice.mutation(api.comicInteractions.likePublication, { publicationId: first, liked: true });
  await comment(bob, first);
  jest.advanceTimersByTime(10_000);
  await comment(alice, first);
  expect(await t.run((ctx) => ctx.db.query("comments").collect())).toHaveLength(5);
});

test("les doublons ne consomment pas le quota de vues et changer de clé visiteur ne le contourne pas", async () => {
  const { t } = setup();
  const first = await chapter(t);
  const second = await chapter(t);
  const view = (publicationId, key) => t.mutation(api.comicViews.record, { publicationId, visitorKey: key.repeat(64) });
  await t.run((ctx) => rateLimiter.limit(ctx, "chapterView", { key: first, count: rateLimiter.limits.chapterView.capacity - 2 }));
  await view(first, "a");
  await view(first, "a");
  await view(first, "b");
  await view(first, "c");
  await view(second, "c");
  const views = await t.run((ctx) => ctx.db.query("recentChapterViews").collect());
  expect(views.map(({ publicationId, visitorKey }) => [publicationId, visitorKey[0]])).toEqual([
    [first, "a"], [first, "b"], [second, "c"],
  ]);
});

test("l’envoi d’un brouillon renvoie 429 et le délai avant de traiter le fichier", async () => {
  const { t, alice, bob } = setup();
  const send = (client) => client.fetch(`/comics/draft?draftKey=${crypto.randomUUID()}&revision=0`, {
    method: "POST", headers: { "Content-Type": comicFileType }, body: "illisible",
  });
  expect((await send(t)).status).toBe(401);
  for (let i = 0; i < rateLimiter.limits.saveDraft.capacity; i++) expect((await send(alice)).status).toBe(400);
  const response = await send(alice);
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("5");
  expect(response.headers.get("Access-Control-Allow-Origin")).toBe(origin);
  expect(await response.json()).toEqual({ error: "Trop de demandes. Réessayez dans 5 secondes." });
  expect((await send(bob)).status).toBe(400);
  jest.advanceTimersByTime(5_000);
  expect((await send(alice)).status).toBe(400);
});

test("les trois URL d’envoi R2 exigent un compte et utilisent le même quota avant de contacter R2", async () => {
  const { t, alice } = setup();
  await t.run((ctx) => rateLimiter.limit(ctx, "r2Upload", { key: "alice", count: rateLimiter.limits.r2Upload.capacity }));
  for (const endpoint of [api.r2.generateUploadUrl, api.r2.generateUserUploadUrl, api.r2.generateAvatarUploadUrl]) {
    await expect(t.mutation(endpoint, {})).rejects.toThrow("Connectez-vous");
    await expect(alice.mutation(endpoint, {})).rejects.toThrow("RateLimited");
  }
  await expect(t.mutation(api.r2.syncMetadata, { key: "image" })).rejects.toThrow("Connectez-vous");
});

test("la vérification limite aussi les adresses inconnues, indépendamment de la casse", async () => {
  const { t } = setup();
  const verify = (email) => t.fetch("/api/auth/send-verification-email", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }),
  });
  expect((await verify("alice@example.org")).status).toBe(200);
  expect((await verify("Alice@example.org")).status).toBe(200);
  const response = await verify("ALICE@example.org");
  expect(response.status).toBe(429);
  expect(response.headers.get("Retry-After")).toBe("60");
  expect(await response.json()).toMatchObject({ code: "RATE_LIMITED" });
  expect((await verify("bob@example.org")).status).toBe(200);
});
