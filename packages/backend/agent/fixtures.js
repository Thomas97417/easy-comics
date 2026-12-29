import { origin } from "../testing/bucket";
import { mockObjectTransfers, objectWorker } from "../testing/objects";
import { expect, mock, spyOn } from "bun:test";
import { createConvexTest } from "../testing/convex";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { seal } from "../convex/agent/vault";

export const agent = api.agent;
export const draftKey = crypto.randomUUID();
export const messageArgs = { draftKey, paginationOpts: { cursor: null, numItems: 10 } };
export const sendArgs = {
  draftKey,
  requestId: crypto.randomUUID(),
  text: "Deux planches",
  attachments: [],
  sources: [],
  context: JSON.stringify({
    title: "Voyage",
    active: "p1",
    pages: [{ id: "p1", name: "Page 1", width: 1000, height: 1400 }],
    layers: [],
    selection: [],
  }),
};
const sample = {
  message: "Voici le découpage.",
  commands: [
    { tool: "createLayout", pageId: "p1", layout: "split", frames: [{ id: "a" }, { id: "b" }] },
    ...["a", "b"].map((id) => ({ tool: "generateImage", pageId: "p1", id, prompt: "Un quai" })),
  ],
};
const savedSecret = process.env.AGENT_ENCRYPTION_KEY;
export function restoreMocks() {
  mock.restore();
  if (savedSecret === undefined) delete process.env.AGENT_ENCRYPTION_KEY;
  else process.env.AGENT_ENCRYPTION_KEY = savedSecret;
}

export async function setup(http) {
  process.env.AGENT_ENCRYPTION_KEY = "x".repeat(32);
  const t = createConvexTest({
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./http.ts": () => ({ default: http }),
    "./billing/polar.ts": () => import("../convex/billing/polar"),
    "./billing/orders.ts": () => import("../convex/billing/orders"),
    "./auth.ts": () => import("../convex/auth"),
    "./agent/turns.ts": () => import("../convex/agent/turns"),
    "./agent/storyReview.ts": () => import("../convex/agent/storyReview"),
    "./agent/storySeries.ts": () => import("../convex/agent/storySeries"),
    "./agent/keys.ts": () => import("../convex/agent/keys"),
    "./agent/dictation.ts": () => import("../convex/agent/dictation"),
    "./agent/providerKeys.ts": () => import("../convex/agent/providerKeys"),
    "./agent/steps.ts": () => import("../convex/agent/steps"),
    "./agent/files.ts": () => import("../convex/agent/files"),
    "./agent/worker.ts": () => import("../convex/agent/worker"),
    "./agent/director.ts": () => import("../convex/agent/director"),
    "./agent/directorWorker.ts": () => import("../convex/agent/directorWorker"),
    "./agent/oauth.ts": () => import("../convex/agent/oauth"),
    "./agent/openrouter.ts": () => import("../convex/agent/openrouter"),
    "./agent/studio.ts": () => import("../convex/agent/studio"),
    "./agent/memory.ts": () => import("../convex/agent/memory"),
  });
  mockObjectTransfers();
  const queued = [];
  const timeouts = [];
  spyOn(globalThis, "setTimeout").mockImplementation((fn, delay) => {
    (delay > 100000 ? timeouts : queued).push(fn);
    return 0;
  });
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Test", emailVerified: true, email: identity.subject + "@example.org" };
  });
  await t.run((ctx) => ctx.db.insert("agentKeys", { ownerId: "alice", sealed: seal("alice", "test-only") }));
  const alice = t.withIdentity({ subject: "alice" });
  const bob = t.withIdentity({ subject: "bob" });
  const state = async () => ({
    ...(await alice.query(agent.studio.get, { draftKey })),
    turns: (await alice.query(agent.studio.messages, messageArgs)).page.reverse(),
  });
  return { t, alice, bob, state, queued, timeouts };
}

export function routerChunk(delta, finish_reason, usage, id = "turn") {
  return `data: ${JSON.stringify({
    id, object: "chat.completion.chunk", created: 123, model: "google/gemini-3.5-flash",
    choices: [{ index: 0, delta, finish_reason }], usage,
  })}\n\n`;
}

export function routerStream(delta, cost = 0.01) {
  const part = routerChunk(delta, delta.tool_calls ? "tool_calls" : "stop", {
    prompt_tokens: 120, completion_tokens: 30, total_tokens: 150, cost,
  });
  return new Response(part + "data: [DONE]\n\n", { headers: { "content-type": "text/event-stream" } });
}

export function toolCalls(...calls) {
  return {
    role: "assistant",
    tool_calls: calls.map(([name, args], index) => ({
      index, id: "call_" + name, type: "function", function: { name, arguments: JSON.stringify(args) },
    })),
  };
}

export function respond(...answers) {
  const calls = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const req = new Request(input, init);
    if (req.url.endsWith("/endpoints")) return Response.json({ endpoints: [] });
    calls.push(await req.json());
    const answer = answers.shift();
    if (!answer || !req.url.endsWith("/chat/completions")) throw new Error("Appel inattendu");
    const delta = answer.tool_calls ? answer : { content: typeof answer === "string" ? answer : JSON.stringify(answer) };
    return routerStream(delta, .01 * calls.length);
  });
  return calls;
}

// Anthropic sends cached messages as content blocks.
export function routerText({ content }) {
  return Array.isArray(content) ? content.map((part) => part.text).join("\n") : content;
}

export function requestsTo(path) {
  return Promise.all(globalThis.fetch.mock.calls
    .map(([input, init]) => new Request(input instanceof Request ? input.clone() : input, init))
    .filter((request) => request.url.endsWith(path))
    .map((request) => request.json()));
}

export function routerPlanSchema(request) {
  expect(request.stream).toBe(true);
  expect(request.response_format).toBeUndefined();
  expect(request.tools.length).toBeGreaterThan(0);
  const system = routerText(request.messages[0]);
  expect(system).toContain("updateLayer");
  expect(system).toContain("objet JSON");
  return JSON.parse(system.trim().split("\n").at(-1));
}

export const generatedUrl = "https://storage.googleapis.com/openrouter-generated-media-us/v1/test.png?X-Goog-Signature=secret";
export const generatedPng = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64",
);

export function provider(plan = sample, failAt, expectedKey = "test-only") {
  const calls = [];
  spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const request = new Request(input, init);
    const url = request.url;
    if (url.endsWith("/endpoints")) {
      return Response.json({
        endpoints: [{ pricing: [{ unit: "image", billable: "output_image", cost_usd: 0.04 }] }],
      });
    }
    if (url.startsWith(origin + "/")) return objectWorker(input, init);
    if (url === generatedUrl) return new Response(generatedPng, { headers: { "Content-Type": "image/png" } });
    if (url.includes("/images/jobs/")) {
      return Response.json({ status: "completed", urls: [generatedUrl], usage: { cost: 0.04 } });
    }
    const body = await request.clone().json();
    if (url.endsWith("/chat/completions")) {
      expect(routerPlanSchema(body).required).toContain("commands");
      expect(request.headers.get("authorization")).toBe("Bearer " + expectedKey);
      return routerStream({ content: JSON.stringify(plan) });
    }
    if (!url.endsWith("/images/jobs")) throw new Error("Appel inattendu");
    calls.push(body.prompt);
    if (calls.length === failAt) return Response.json({ error: { code: 402 } }, { status: 402 });
    const id = "gen-img-" + calls.length;
    return Response.json({ id, polling_url: url + "/" + id, status: "pending" }, { status: 202 });
  });
  return calls;
}
