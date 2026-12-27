import { afterEach, expect, spyOn, test } from "bun:test";
import { draw } from "../convex/agent/openrouter";
import * as storage from "../convex/files/storage";
import { sha256 } from "../storage/signature";
import { seedFile, signedObject } from "../testing/objects";
import { agent, draftKey, generatedPng, generatedUrl, provider, requestsTo, restoreMocks, routerStream, sendArgs, setup } from "./fixtures";
import { defaultOptions } from "./models";

afterEach(restoreMocks);
const job = { id: "gen-img-1", status: "pending", polling_url: "https://eu.openrouter.ai/api/v1/images/jobs/gen-img-1" };
const drawOne = () => draw("key", { settings: defaultOptions, cards: [] }, { aspect: 1, prompt: "Gare" }, []);
const result = { status: "completed", urls: [generatedUrl], usage: { cost: 0.04 } };

test("les références, zooms et résultats OpenRouter circulent par liens sans lecture ou dépôt binaire dans Convex", async () => {
  const { t, alice, queued, state } = await setup();
  const file = await t.run(async ctx => ctx.db.insert("agentFiles", {
    draftKey, ownerId: "alice", storage: await seedFile(ctx, new Blob(["planche"], { type: "image/jpeg" })),
  }));
  const calls = provider({
    message: "Le quai",
    commands: [{ tool: "generateImage", pageId: "p1", id: "a", prompt: "Gare",
      bounds: { x: 0, y: 0, width: 900, height: 600 } }],
  });
  const crop = { page: 1, x: 10, y: 20, width: 30, height: 40 };
  globalThis.fetch.mockResolvedValueOnce(routerStream({ role: "assistant", tool_calls: [{
    index: 0, id: "crop", type: "function", function: { name: "getPagePreview", arguments: JSON.stringify(crop) },
  }] }));
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs, attachments: [file], referencePages: [{ file, name: "Gare" }],
  });
  while (queued.length) await queued.shift()();
  const chats = await requestsTo("/chat/completions");
  const zoom = chats[1].messages.at(-1).content.find(part => part.type === "image_url").image_url.url;
  expect(new URL(zoom).searchParams.get("crop")).toBe("10,20,30,40");
  expect(await (await signedObject(zoom)).text()).toBe("planche");
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn.status).toBe("ready");
  expect(calls).toHaveLength(1);
  expect(globalThis.fetch.mock.calls.some(([url, init]) => String(url).startsWith("https://files.test/") && init?.method !== "POST")).toBe(false);
  expect(storage.storeFile).not.toHaveBeenCalled();
  const [request] = await requestsTo("/images/jobs");
  expect(JSON.stringify([chats, request])).not.toContain("base64");
  expect(request.response_format).toBe("url");
  expect(await (await signedObject(request.input_references[0].image_url.url)).text()).toBe("planche");
  const output = await t.run(async ctx => ctx.db.get((await ctx.db.get(turn.outputs[0])).storage));
  expect(output).toMatchObject({
    contentType: "image/png", size: generatedPng.length, sha256: await sha256(new Blob([generatedPng])),
  });
  expect(output.key).toStartWith("agent/alice/");
  expect(JSON.stringify([turn, output])).not.toContain("X-Goog-Signature");
});

test("une tâche régionale en cours est consultée sans réémettre la commande payante", async () => {
  const timer = spyOn(globalThis, "setTimeout").mockImplementation(fn => queueMicrotask(fn));
  const fetch = spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json(job, { status: 202 }))
    .mockResolvedValueOnce(Response.json({ ...job, status: "in_progress" }))
    .mockResolvedValueOnce(Response.json(result));
  expect(await drawOne()).toEqual({ url: generatedUrl, cost: 0.04 });
  expect(timer.mock.calls.map(([, delay]) => delay)).toEqual([1000]);
  expect(fetch.mock.calls.map(([url, init]) => [init.method, url])).toEqual([
    ["POST", "https://openrouter.ai/api/v1/images/jobs"], ["GET", job.polling_url], ["GET", job.polling_url],
  ]);
});

test("aucune clé envoyée aux liens de suivi étrangers, aucun repli sur le Base64 ou nouvel achat", async () => {
  const fetch = spyOn(globalThis, "fetch");
  for (const response of [
    { ...job, polling_url: job.polling_url.replace("eu.openrouter.ai", "example.org") },
    { ...job, polling_url: job.polling_url + "2" },
    { ...result, urls: [], data: [{ b64_json: "secret" }] },
    { ...result, urls: ["https://example.org/secret"] },
  ]) {
    fetch.mockResolvedValueOnce(Response.json(response));
    await expect(drawOne()).rejects.toThrow("invalide");
  }
  fetch.mockResolvedValueOnce(Response.json({ error: { message: "Stored image URLs disabled by ZDR" } }, { status: 400 }));
  await expect(drawOne()).rejects.toThrow("URL temporaires");
  expect(fetch).toHaveBeenCalledTimes(5);
});

test("un import refusé conserve le coût connu et ne publie ni URL ni fichier", async () => {
  const { t, alice, state, queued } = await setup();
  provider();
  const id = await alice.mutation(agent.turns.send, sendArgs);
  await queued.shift()();
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  globalThis.fetch.mockResolvedValueOnce(Response.json(job, { status: 202 }))
    .mockResolvedValueOnce(Response.json(result))
    .mockResolvedValueOnce(new Response(generatedUrl, { status: 502 }));
  await queued.shift()();
  const [turn] = (await state()).turns;
  expect(turn).toMatchObject({ status: "failed", outputs: [], costs: { images: [{ amount: 0.04, known: true }] } });
  expect(JSON.stringify(turn)).not.toContain("X-Goog-Signature");
  expect(await requestsTo("/images/jobs")).toHaveLength(1);
  expect(await t.run(ctx => ctx.db.query("r2Files").collect())).toHaveLength(0);
});
