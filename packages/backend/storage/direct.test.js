import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { fakeBucket, origin, secret } from "../testing/bucket";
import { sha256, sign } from "./signature";
import { maxImageBytes } from "./image";

const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const drawing = {
  model: "openai/gpt-image-2.6-flare", apiKey: "test-secret", prompt: "Une gare",
  references: [], aspect: "3:2",
};
const gemini = { ...drawing, model: "gemini/gemini-nano-banana-2.1" };
afterEach(() => mock.restore());

async function job(data = drawing, key = "agent/alice/" + crypto.randomUUID()) {
  const bucket = new Map();
  const send = fakeBucket({ bucket });
  const body = JSON.stringify(data);
  const url = await sign(origin, secret, key, "POST", { drawingHash: await sha256(body) });
  const post = (payload = body) => send(url, { method: "POST", body: payload });
  return { post, body, url, key, bucket };
}

test("un seul appel OpenAI, même si deux requêtes identiques arrivent en parallèle", async () => {
  const { post, key, bucket, url } = await job();
  const calls = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ data: [{ b64_json: png }] }));
  const responses = await Promise.all([post(), post()]);
  expect(responses.map(r => r.status).sort()).toEqual([201, 409]);
  expect((await post()).status).toBe(409);
  expect(calls).toHaveBeenCalledTimes(1);
  const [endpoint, init] = calls.mock.calls[0];
  expect(endpoint).toBe("https://api.openai.com/v1/images/generations");
  expect(init.redirect).toBe("manual");
  expect(init.headers.get("authorization")).toBe("Bearer " + drawing.apiKey);
  expect(init.headers.has("x-goog-api-key")).toBe(false);
  expect(JSON.parse(init.body)).toEqual({
    model: "gpt-image-2.6-flare", prompt: drawing.prompt, size: "1536x1024", quality: "medium", output_format: "png", n: 1,
  });
  const response = responses.find(r => r.status === 201);
  expect(response.headers.get("cache-control")).toContain("no-store");
  const info = await response.json();
  expect(info).toEqual({ contentType: "image/png", size: 70, sha256: await sha256(bucket.get(key).blob) });
  expect(url + JSON.stringify(info)).not.toContain(drawing.apiKey);
});

test("Gemini sans référence demande une illustration 1K non conservée et accepte output_image", async () => {
  const { post } = await job(gemini);
  const calls = spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
    status: "completed", output_image: { data: png, mime_type: "image/png" },
  }));
  expect((await post()).status).toBe(201);
  const [endpoint, init] = calls.mock.calls[0];
  expect(endpoint).toBe("https://generativelanguage.googleapis.com/v1beta/interactions");
  expect(init.headers.get("x-goog-api-key")).toBe(gemini.apiKey);
  expect(init.headers.has("authorization")).toBe(false);
  expect(JSON.parse(init.body)).toMatchObject({
    model: "gemini-nano-banana-2.1", input: gemini.prompt, store: false, stream: false,
    response_format: { type: "image", image_size: "1K", aspect_ratio: "3:2" },
  });
});

test("commande altérée, modèle tiers, destination et références non autorisées sont refusés avant facturation", async () => {
  const calls = spyOn(globalThis, "fetch").mockRejectedValue(new Error("Interdit"));
  const { post, body } = await job();
  expect((await post(body.replace("gare", "ville"))).status).toBe(403);
  const candidate = await job(drawing, "publications/test/" + crypto.randomUUID());
  expect((await candidate.post()).status).toBe(400);
  for (const data of [
    { ...gemini, model: "trame/seedream" }, { ...drawing, aspect: "16:9" },
    { ...drawing, apiKey: "bad\nheader" },
    { ...drawing, references: [{ url: "https://external.test/ref?sig=x", mimeType: "image/png" }] },
    { ...gemini, references: [{ url: origin + "/public?cache=1&sig=x", mimeType: "image/jpeg" }] },
  ]) {
    const { post, bucket } = await job(data);
    expect((await post()).status).toBe(400);
    expect(bucket.size).toBe(0);
  }
  expect(calls).not.toHaveBeenCalled();
});

test("aucune redirection, fuite ou relance après un refus, y compris si le fournisseur cite la clé", async () => {
  const calls = spyOn(globalThis, "fetch");
  for (const [status, message, result] of [
    [307, "redirection", "502"], [400, "API_KEY_INVALID", "401"],
    [429, "insufficient_quota", "402"], [429, "rate_limit", "429"],
  ]) {
    calls.mockResolvedValueOnce(Response.json({ message: message + drawing.apiKey }, {
      status, headers: { Location: "https://external.test/" },
    }));
    const { post } = await job();
    const response = await post();
    expect(response.status).toBe(502);
    expect(response.headers.get("X-Provider-Status")).toBe(result);
    expect(await response.text()).toBe("");
    expect((await post()).status).toBe(409);
  }
  expect(calls).toHaveBeenCalledTimes(4);
});

test("un résultat incomplet, trop lourd ou de format invalide ne devient jamais une illustration", async () => {
  const calls = spyOn(globalThis, "fetch");
  for (const response of [
    Response.json({ status: "failed", output_image: { data: png } }),
    Response.json({ status: "completed", output_image: { data: png, mime_type: "image/jpeg" } }),
    Response.json({ status: "completed", output_image: { data: "AAAA" } }),
    new Response("{}", { headers: { "Content-Length": String(maxImageBytes * 2) } }),
  ]) {
    calls.mockResolvedValueOnce(response);
    const { post, key, bucket } = await job(gemini);
    expect((await post()).status).toBe(422);
    expect(bucket.get(key).size).toBe(0);
  }
});
