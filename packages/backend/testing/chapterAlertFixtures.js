import { afterAll, afterEach, beforeAll, beforeEach, jest, mock, spyOn } from "bun:test";
import { getFunctionName } from "convex/server";
import { api, internal } from "../convex/_generated/api";
import { internalAction } from "../convex/_generated/server";
import { authComponent } from "../convex/auth";
import * as env from "../convex/env";
import { resend } from "../convex/mail/outbox";
import { createConvexTest } from "./convex";
import { seedFile } from "./objects";

const original = { ...env };
export const site = "https://trame.example";
export const from = "Trame <bonjour@trame.example>";
const variables = ["CONVEX_SITE_URL", "CHAPTER_EMAIL_DAILY_LIMIT", "CHAPTER_EMAIL_MONTHLY_LIMIT"];
const previous = Object.fromEntries(variables.map(key => [key, process.env[key]]));
export const settings = api.chapterAlerts;
export const user = (_id) => ({ _id, name: _id, email: _id + "@example.org", emailVerified: _id !== "unverified" });

beforeAll(() => { mock.module("../convex/env", () => ({ ...original, SITE_URL: site, EMAIL_FROM: from })); });
afterAll(() => { mock.module("../convex/env", () => original); });
beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-03-10T12:00:00Z"));
  process.env.CONVEX_SITE_URL = "https://example.convex.site";
  delete process.env.CHAPTER_EMAIL_DAILY_LIMIT;
  delete process.env.CHAPTER_EMAIL_MONTHLY_LIMIT;
  spyOn(authComponent, "safeGetAuthUser").mockImplementation(async ctx => {
    const identity = await ctx.auth.getUserIdentity();
    return identity && user(identity.subject);
  });
  spyOn(authComponent, "getAnyUserById").mockImplementation(async (_, id) => user(id));
  spyOn(resend, "sendEmail").mockResolvedValue("mock");
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
  for (const key of variables) {
    if (previous[key] === undefined) delete process.env[key];
    else process.env[key] = previous[key];
  }
});

export async function setup() {
  const t = createConvexTest({
    "./chapterAlerts.ts": () => import("../convex/chapterAlerts"),
    "./comicInteractions.ts": () => import("../convex/comicInteractions"),
    "./comicNotifications.ts": () => import("../convex/comicNotifications"),
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comics/thumbnailWorker.ts": async () => ({ generate: internalAction(async () => false) }),
    "./http.ts": () => import("../convex/http"),
    "./mail/outbox.ts": () => import("../convex/mail/outbox"),
    "./sendEmails.tsx": () => import("../convex/sendEmails"),
  });
  const reader = subject => t.withIdentity({ subject });
  const { creatorId, seriesId } = await t.run(async ctx => {
    const creatorId = await ctx.db.insert("creators", { userId: "alice", name: "alice" });
    const seriesId = await ctx.db.insert("series", {
      ownerId: "alice", creatorId, title: "L’envol", description: "", chapterCount: 1, likeCount: 0, webtoon: true,
    });
    return { creatorId, seriesId };
  });
  const follow = (name, following = true) => reader(name).mutation(api.comicInteractions.followSeries, { seriesId, following });
  const bell = (name, subscribed = true) => reader(name).mutation(settings.setSeries, { seriesId, subscribed });
  async function publish(publishAt) {
    jest.setSystemTime(Date.now() + 10);
    const draft = await t.run(async ctx => {
      const file = await seedFile(ctx, new Blob(["page"]));
      const projectId = await ctx.db.insert("comicProjects", {
        ownerId: "alice", title: "Le retour", draftKey: crypto.randomUUID(), revision: 1, updatedAt: 1,
        original: file, pageCount: 1, slices: [1200], webtoon: true,
      });
      return { pages: [file], cover: file, projectId };
    });
    return t.mutation(internal.comics.publishing.publish, {
      ownerId: "alice", name: "alice", seriesId, description: "", revision: 1, ...draft, publishAt,
    });
  }
  // Exécuter les tâches échues dans l’ordre, sans avancer jusqu’au prochain jour.
  const done = new Set();
  async function flush() {
    const jobs = await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect());
    const due = jobs.filter(j => j.scheduledTime <= Date.now() && j.state.kind === "pending" && !done.has(j._id));
    for (const job of due) {
      done.add(job._id);
      for (const fn of [internal.comics.publishing.release, internal.comicNotifications.deliver]) {
        if (job.name === getFunctionName(fn)) await t.mutation(fn, job.args[0]);
      }
      const send = internal.sendEmails.sendChapterBatch;
      if (job.name === getFunctionName(send)) await t.action(send, job.args[0]);
    }
    if (due.length) await flush();
  }
  const sent = () => resend.sendEmail.mock.calls.map(([, email]) => email);
  return { t, seriesId, creatorId, reader, follow, bell, publish, flush, sent };
}
