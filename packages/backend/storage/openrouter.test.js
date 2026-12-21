import { afterEach, expect, mock, spyOn, test } from "bun:test";
import sharp from "sharp";
import { fakeBucket, origin, secret } from "../testing/bucket";
import { sha256, sign } from "./signature";
import { maxImageBytes } from "./image";

afterEach(() => mock.restore());
const key = "agent/alice/" + crypto.randomUUID();
const source = "https://openrouter.ai/api/v1/images/media/signed-output";
const gcs = "https://storage.googleapis.com/openrouter-generated-media-us/v1/example?X-Goog-Signature=private";
const post = (body = source) => ({ method: "POST", body });
const target = async (input = source, dest = key) => sign(origin, secret, dest, "POST", { importHash: await sha256(input) });
const jpeg = new Uint8Array([255, 216, 255, 224, 1, 2, 255, 217]);

test("un import signé lie le lien source au fichier privé, sans le dévoiler ni écraser l’objet", async () => {
  const send = fakeBucket();
  const url = await target();
  const fetch = spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    input === source ? Response.redirect(gcs) : new Response(jpeg, { headers: { "content-type": "image/jpeg" } }));
  expect(url).not.toContain("signed-output");
  expect((await send(url, post(gcs))).status).toBe(403);
  expect((await send(url.replace("alice", "bob"), post())).status).toBe(403);
  expect((await send(url.replace(/exp=\d+/, "exp=1"), post())).status).toBe(403);
  expect((await send(await target(source, "projects/alice/" + crypto.randomUUID()), post())).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
  const saved = await send(url, post());
  expect(saved.status).toBe(201);
  expect(await saved.json()).toEqual({ contentType: "image/jpeg", size: jpeg.length, sha256: await sha256(jpeg.buffer) });
  expect(fetch.mock.calls.map(([url, init]) => [url, init.redirect, init.headers])).toEqual([
    [source, "manual", undefined], [gcs, "manual", undefined],
  ]);
  expect((await send(url, post())).status).toBe(409);
  expect((await send(origin + "/" + key)).status).toBe(403);
  const object = await send(await sign(origin, secret, key, "GET"));
  expect(object.headers.get("content-type")).toBe("image/jpeg");
  expect(new Uint8Array(await object.arrayBuffer())).toEqual(jpeg);
});

test("le Worker refuse une seconde redirection sans la suivre ni écrire dans R2", async () => {
  const send = fakeBucket();
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.redirect(gcs))
    .mockResolvedValueOnce(Response.redirect(source));
  expect((await send(await target(), post())).status).toBe(502);
  expect(fetch.mock.calls.map(([url, init]) => [url, init.redirect])).toEqual([
    [source, "manual"], [gcs, "manual"],
  ]);
  expect((await send(await sign(origin, secret, key, "GET"))).status).toBe(404);
});

test("l’import refuse les autres hôtes, les redirections externes et les réponses invalides", async () => {
  const send = fakeBucket();
  const url = await target();
  const fetch = spyOn(globalThis, "fetch").mockResolvedValueOnce(Response.redirect("https://example.org/secret"));
  for (const bad of [source.replace("https:", "http:"), source.replace(".ai/", ".ai.example.org/"),
    source.replace("/media/", "/jobs/"), gcs.replace("openrouter-generated-media-us", "another-bucket"),
    gcs.split("?")[0], "data:image/jpeg;base64,abc"]) {
    expect((await send(await target(bad), post(bad))).status).toBe(403);
  }
  expect(fetch).not.toHaveBeenCalled();
  expect((await send(url, post())).status).toBe(502);
  expect(fetch).toHaveBeenCalledTimes(1);
  for (const [response, code] of [
    [new Response("html", { headers: { "Content-Type": "image/png" } }), 415],
    [new Response(jpeg, { headers: { "Content-Type": "image/png" } }), 415],
    [new Response(jpeg, { headers: { "Content-Length": String(maxImageBytes + 1) } }), 413],
    [new Response(new Uint8Array(maxImageBytes + 1)), 413],
    [new Response("expired", { status: 403 }), 502],
  ]) {
    fetch.mockResolvedValueOnce(response);
    expect((await send(url, post())).status).toBe(code);
  }
  expect((await send(await sign(origin, secret, key, "GET"))).status).toBe(404);
});

test("le Worker applique le zoom signé avant le redimensionnement de l’aperçu privé", async () => {
  const transforms = [];
  // Miniflare ignore trim. Exécuter ici les paramètres transmis à Images avec Sharp.
  const pixels = async stream => sharp(Buffer.from(await new Response(stream).arrayBuffer()));
  const images = {
    info: async stream => (await pixels(stream)).metadata(),
    input(stream) {
      return {
        transform(params) { transforms.push(params); return this; },
        async output() {
          const image = await pixels(stream);
          const [{ trim }, { width, height }] = transforms;
          const jpeg = await image.extract(trim).resize(width, height, { fit: "inside" }).jpeg().toBuffer();
          return { image: () => new Blob([jpeg]).stream() };
        },
      };
    },
  };
  const send = fakeBucket({ IMAGES: images });
  const original = await sharp({ create: { width: 800, height: 1000, channels: 3, background: "blue" } })
    .jpeg().toBuffer();
  const body = new Blob([original], { type: "image/jpeg" });
  const upload = { size: body.size, contentType: body.type, sha256: await sha256(body) };
  expect((await send(await sign(origin, secret, key, "PUT", { upload }), { method: "PUT", body })).status).toBe(201);
  const preview = { size: 768, crop: { x: 25, y: 30, width: 50, height: 40 } };
  const url = await sign(origin, secret, key, "GET", { preview });
  expect((await send(url.replace("768", "1200"))).status).toBe(403);
  const result = await send(url);
  expect(result.headers.get("content-type")).toBe("image/jpeg");
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect(await images.info(result.body)).toMatchObject({ width: 768, height: 768, format: "jpeg" });
  expect(transforms).toEqual([
    { trim: { left: 200, top: 300, width: 400, height: 400 } },
    { width: 768, height: 768, fit: "contain" },
  ]);
});
