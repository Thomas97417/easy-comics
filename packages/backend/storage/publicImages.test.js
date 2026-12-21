import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { fakeBucket, origin, secret } from "../testing/bucket";
import { sha256, sign } from "./signature";

const originalCaches = globalThis.caches;
const path = "thumbnails/catalog/serie/" + crypto.randomUUID();
const link = (key = path, options = {}, method = "GET") => sign(origin, secret, key, method, { published: true, ...options });

afterEach(() => {
  if (originalCaches === undefined) delete globalThis.caches;
  else globalThis.caches = originalCaches;
  mock.restore();
});

function setup() {
  const entries = new Map();
  const cache = {
    match: mock(async key => entries.get(key)?.clone()),
    put: mock(async (key, response) => entries.set(key, response)),
    delete: mock(async key => entries.delete(key)),
  };
  globalThis.caches = { default: cache };
  const bucket = new Map();
  const pending = [];
  const send = fakeBucket({ bucket, ctx: { waitUntil: promise => pending.push(promise) } });
  async function upload(key = path, contentType = "image/webp") {
    const body = new Blob(["image"], { type: contentType });
    const upload = { size: body.size, contentType, sha256: await sha256(body) };
    const url = await sign(origin, secret, key, "PUT", { upload });
    expect((await send(url, { method: "PUT", body })).status).toBe(201);
  }
  return { send, upload, cache, bucket, flush: () => Promise.all(pending) };
}

test("les images publiques partagent le cache après renouvellement des liens, sans relire R2", async () => {
  const { send, upload, cache, bucket, flush } = setup();
  const now = Date.now();
  const clock = spyOn(Date, "now").mockReturnValue(now);
  const reads = spyOn(bucket, "get");
  for (const key of [path, "publications/abc/page", "publications/series/abc/cover", "avatars/abc/r2-photo", "avatars/abc/thumbnails/photo"]) {
    clock.mockReturnValue(now);
    await upload(key);
    const url = await link(key);
    const first = await send(url);
    expect(first.headers.get("X-Trame-Cache")).toBe("MISS");
    expect(first.headers.get("Cache-Control")).toContain("max-age=86400");
    expect(await first.text()).toBe("image");
    await flush();
    const [internal, copy] = cache.put.mock.calls.at(-1);
    expect(internal).not.toContain("?");
    expect(copy.headers.get("Cache-Control")).toBe("public, max-age=3600");
    clock.mockReturnValue(now + 86400000);
    const renewed = await link(key);
    expect(renewed).not.toBe(url);
    const hit = await send(renewed);
    expect(hit.headers.get("X-Trame-Cache")).toBe("HIT");
    expect(hit.headers.get("X-File-Sha256")).toBe(first.headers.get("X-File-Sha256"));
    expect(await hit.text()).toBe("image");
  }
  expect(reads).toHaveBeenCalledTimes(5);
  expect(cache.put).toHaveBeenCalledTimes(5);
});

test("une entrée chaude reste soumise à la signature, au verbe et à la date d’expiration", async () => {
  const { send, upload, cache, flush } = setup();
  await upload();
  const url = await link();
  await (await send(url)).text();
  await flush();
  expect((await send(url.split("?")[0])).status).toBe(403);
  expect((await send(url.replace("cache=1", "cache=0"))).status).toBe(403);
  expect((await send(url, { method: "HEAD" })).status).toBe(403);
  const exp = Number(new URL(url).searchParams.get("exp")) * 1000;
  const clock = spyOn(Date, "now").mockReturnValue(exp - 7000);
  expect((await send(url)).headers.get("Cache-Control")).toContain("max-age=7,");
  clock.mockReturnValue(exp);
  expect((await send(url)).status).toBe(403);
  expect(cache.match).toHaveBeenCalledTimes(2);
});

test("les lectures privées, partielles et temporaires contournent même un cache chaud", async () => {
  const { send, upload, cache, flush } = setup();
  await upload();
  const url = await link();
  await (await send(url)).text();
  await flush();
  const partial = await send(await link(path, { prefix: 2 }));
  expect(await partial.text()).toBe("im");
  for (const response of [
    partial, await send(await link(path, { published: false })),
    await send(await link(path, { from: "staging/" + crypto.randomUUID() })),
    await send(url, { headers: { Range: "bytes=0-1" } }),
  ]) {
    expect(response.headers.get("X-Trame-Cache")).toBe("BYPASS");
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  }
  const head = await send(await link(path, {}, "HEAD"), { method: "HEAD" });
  expect(head.body).toBeNull();
  expect(head.headers.get("X-Trame-Cache")).toBe("BYPASS");
  const preview = await send(await link(path, { preview: { size: 12 } }));
  expect(preview.status).toBe(400);
  for (const key of ["projects/owner/id/draft", "thumbnails/projects/id", "agent/owner/file", "staging/id"]) {
    await upload(key);
    expect((await send(await link(key))).headers.get("Cache-Control")).toContain("no-store");
  }
  expect(cache.match).toHaveBeenCalledTimes(1);
  expect(cache.put).toHaveBeenCalledTimes(1);
});

test("la suppression retire la copie locale, les erreurs et les autres formats ne sont jamais mis en cache", async () => {
  const { send, upload, cache, flush } = setup();
  await upload();
  const url = await link();
  await (await send(url)).text();
  await flush();
  const remove = await sign(origin, secret, path, "DELETE");
  expect((await send(remove, { method: "DELETE" })).status).toBe(204);
  expect(cache.delete).toHaveBeenCalledWith(cache.put.mock.calls[0][0]);
  expect((await send(url)).status).toBe(404);
  await upload(path, "application/octet-stream");
  expect((await send(url)).headers.get("Cache-Control")).toContain("no-store");
  expect(cache.put).toHaveBeenCalledTimes(1);
});

test("une panne du cache ne bloque ni la lecture R2 ni la suppression", async () => {
  const { send, upload, cache, flush } = setup();
  await upload();
  for (const fn of Object.values(cache)) fn.mockRejectedValue(new Error("Cache indisponible"));
  const warnings = spyOn(console, "warn").mockImplementation(() => {});
  expect(await (await send(await link())).text()).toBe("image");
  await flush();
  const remove = await sign(origin, secret, path, "DELETE");
  expect((await send(remove, { method: "DELETE" })).status).toBe(204);
  expect(warnings).toHaveBeenCalledTimes(2);
});
