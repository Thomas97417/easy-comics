import { expect, mock, spyOn } from "bun:test";
import { convexTest } from "convex-test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import schema from "../convex/schema";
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

export async function setup() {
  process.env.AGENT_ENCRYPTION_KEY = "x".repeat(32);
  const t = convexTest(schema, {
    "./_generated/api.js": () => import("../convex/_generated/api"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comicProjects.ts": () => import("../convex/comicProjects"),
    "./auth.ts": () => import("../convex/auth"),
    "./agent/turns.ts": () => import("../convex/agent/turns"),
    "./agent/keys.ts": () => import("../convex/agent/keys"),
    "./agent/providerKeys.ts": () => import("../convex/agent/providerKeys"),
    "./agent/steps.ts": () => import("../convex/agent/steps"),
    "./agent/files.ts": () => import("../convex/agent/files"),
    "./agent/worker.ts": () => import("../convex/agent/worker"),
    "./agent/oauth.ts": () => import("../convex/agent/oauth"),
    "./agent/studio.ts": () => import("../convex/agent/studio"),
  });
  const queued = [];
  const timeouts = [];
  spyOn(globalThis, "setTimeout").mockImplementation((fn, delay) => {
    (delay > 100000 ? timeouts : queued).push(fn);
    return 0;
  });
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && { _id: identity.subject, name: "Test" };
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

export function provider(plan = sample, failAt) {
  const calls = [];
  spyOn(globalThis, "fetch").mockImplementation(async (url, options) => {
    if (url.endsWith("/endpoints")) {
      return Response.json({
        endpoints: [{ pricing: [{ unit: "image", billable: "output_image", cost_usd: 0.04 }] }],
      });
    }
    const body = JSON.parse(options.body);
    if (url.endsWith("/chat/completions")) {
      expect(body.response_format).toEqual({ type: "json_object" });
      expect(body.messages[0].content).toContain('"updateLayer"');
      return Response.json({
        choices: [{ message: { content: JSON.stringify(plan) } }],
        usage: { cost: 0.01 },
      });
    }
    if (!url.endsWith("/images")) throw new Error("Appel inattendu");
    calls.push(body.prompt);
    if (calls.length === failAt) return Response.json({ error: { code: 402 } }, { status: 402 });
    return Response.json({
      data: [
        {
          b64_json:
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
        },
      ],
      usage: { cost: 0.04 },
    });
  });
  return calls;
}
