import { expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { dayMs } from "../convex/mail/quota";
import { from, settings, setup, site, user } from "./chapterAlertFixtures";
import { publicUrl, seedFile } from "./objects";

test("les alertes exigent un suivi et une adresse vérifiée, la pause conserve les cloches", async () => {
  const { reader, t, follow, seriesId, bell } = await setup();
  const me = reader("bob");
  const prefs = () => me.query(settings.preferences, { seriesId });
  expect(await t.query(settings.preferences, {})).toBeNull();
  await expect(t.mutation(settings.setEnabled, { enabled: false })).rejects.toThrow("Connectez-vous");
  await expect(bell("bob")).rejects.toThrow("Suivez");
  await follow("unverified");
  await expect(bell("unverified")).rejects.toThrow("Vérifiez");
  await follow("alice");
  await expect(bell("alice")).rejects.toThrow("indisponibles");
  await follow("bob");
  expect(await prefs()).toEqual({ subscribed: false, verified: true, enabled: true });
  await bell("bob");
  await me.mutation(settings.setEnabled, { enabled: false });
  expect(await prefs()).toMatchObject({ subscribed: true, enabled: false });
  await me.mutation(settings.setEnabled, { enabled: true });
  expect(await prefs()).toMatchObject({ subscribed: true, enabled: true });
  await follow("bob", false);
  await follow("bob");
  expect((await prefs()).subscribed).toBe(false);
});

test("les suivis sont paginés par lecteur sans exposer de jeton ni déplacer les séries à chaque clic", async () => {
  const { t, reader, follow, bell, seriesId, creatorId } = await setup();
  const bob = reader("bob");
  const list = (cursor = null) => bob.query(settings.followedSeries, { paginationOpts: { cursor, numItems: 1 } });
  await follow("bob");
  await follow("camille");
  await bell("camille");
  const other = await t.run(async ctx => {
    const id = await ctx.db.insert("series", {
      ownerId: "alice", creatorId, title: "Lune", description: "", chapterCount: 1, likeCount: 1,
    });
    await ctx.db.insert("seriesLikes", { userId: "bob", seriesId: id });
    return id;
  });
  const first = await list();
  expect(first.page).toEqual([{ _id: other, title: "Lune", creator: "alice", own: false, cover: null, subscribed: false }]);
  expect(first.isDone).toBe(false);
  expect((await list(first.continueCursor)).page[0].subscribed).toBe(false);
  await bell("bob");
  expect((await list()).page).toEqual(first.page);
  expect((await list(first.continueCursor)).page).toEqual([
    { _id: seriesId, title: "L’envol", creator: "alice", own: false, cover: null, subscribed: true },
  ]);
  const args = { paginationOpts: { cursor: null, numItems: 12 } };
  expect((await t.query(settings.followedSeries, args)).page).toEqual([]);
  expect((await reader("camille").query(settings.followedSeries, args)).page.map(row => row._id)).toEqual([seriesId]);
  await t.run(ctx => ctx.db.patch(other, { privateChapterCount: 1 }));
  await follow("bob", false);
  expect((await bob.query(settings.followedSeries, args)).page).toEqual([]);
});

test("une parution envoie un seul e-mail malgré le double suivi, les reprises et les corrections", async () => {
  const { t, reader, follow, bell, creatorId, publish, flush, sent } = await setup();
  await reader("bob").mutation(api.comicInteractions.follow, { creatorId, following: true });
  await follow("bob");
  await bell("bob");
  await follow("camille");
  await follow("david");
  await bell("david");
  await reader("david").mutation(settings.setEnabled, { enabled: false });
  const { publicationId } = await publish();
  await t.mutation(internal.comicNotifications.deliver, { publicationId, source: "creator", cursor: null });
  await flush();
  expect(sent()).toHaveLength(1);
  const [email] = sent();
  expect(email).toMatchObject({ from, to: "bob@example.org" });
  expect(email.subject).toContain("L’envol");
  expect(email.text).toContain("Chapitre 2 · Le retour");
  expect(email.html).toContain(site + "/email/train.jpg");
  expect(email.html).toContain(site + "/notifications?vue=series");
  expect(email.text).toContain(site + "/notifications?vue=series");
  expect(email.html).toContain(site + "/publications/" + publicationId);
  expect(email.text).not.toContain("une heure");
  expect(await reader("camille").query(api.comicNotifications.hasUnread, {})).toBe(true);
  for (const updatedAt of [undefined, Date.now()]) {
    await t.mutation(internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null, updatedAt });
  }
  await flush();
  expect(sent()).toHaveLength(1);
  // Sans couverture initiale, la publication a fourni sa propre image à la série.
  expect(email.html).not.toContain("/email/cover");
  expect((await t.fetch("/email/cover?id=" + publicationId)).status).toBe(404);
});

test("le mail affiche uniquement la couverture publique de la série et la revérifie à l’ouverture", async () => {
  const { t, seriesId, follow, bell, publish, flush, sent } = await setup();
  await follow("bob");
  await bell("bob");
  const cover = await t.run(async ctx => {
    const cover = await seedFile(ctx, new Blob(["affiche de la série"]));
    await ctx.db.patch(seriesId, { cover });
    return cover;
  });
  const { publicationId } = await publish();
  await flush();
  const path = "/email/cover?id=" + publicationId;
  const [email] = sent();
  expect(email.html).toContain(process.env.CONVEX_SITE_URL + path);
  expect(email.html).toContain('alt="Couverture de la série L’envol"');
  expect(email.html).toContain('width="208"');
  expect(email.html).toContain(site + "/publications/" + publicationId);
  expect(email.text.split(site + "/publications/" + publicationId)).toHaveLength(2);
  const getCover = () => t.fetch(path);
  const response = await getCover();
  expect(response.status).toBe(302);
  expect(response.headers.get("location")).toBe(await t.run(ctx => publicUrl(ctx, cover)));

  const thumbnail = await t.run(ctx => seedFile(ctx, new Blob(["miniature de la série"])));
  await t.run(ctx => ctx.db.patch(seriesId, { cardThumbnail: thumbnail }));
  expect((await getCover()).headers.get("location")).toBe(await t.run(ctx => publicUrl(ctx, thumbnail)));
  await t.run(ctx => ctx.db.patch(seriesId, { coverIsPrivate: true }));
  expect((await getCover()).status).toBe(404);
  expect((await t.query(internal.mail.outbox.chapter, { publicationId })).hasSeriesCover).toBe(false);
  await t.run(ctx => ctx.db.patch(seriesId, { coverIsPrivate: undefined, cover: undefined }));
  expect((await getCover()).status).toBe(404);
  await t.run(async ctx => {
    const chapter = await ctx.db.get(publicationId);
    await ctx.db.patch(publicationId, { cover: undefined });
    await ctx.db.patch(seriesId, { cover: chapter.pages[0] });
  });
  expect((await getCover()).status).toBe(404);
  await t.run(async ctx => {
    await ctx.db.patch(seriesId, { cover });
    await ctx.db.patch(publicationId, { isPrivate: true });
  });
  expect((await getCover()).status).toBe(404);
});

test("le lien de désabonnement est individuel, à usage limité à l’inscription, sans effet au préchargement", async () => {
  const { t, reader, follow, seriesId, bell, publish, flush, sent } = await setup();
  for (const name of ["bob", "camille"]) {
    await follow(name);
    await bell(name);
  }
  await publish();
  await flush();
  const email = sent().find(item => item.to === "bob@example.org");
  const url = new URL(email.headers[0].value.slice(1, -1));
  const path = url.pathname + url.search;
  expect(email.headers[1]).toEqual({ name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" });
  expect(email.html).toContain(site + "/desabonnement" + url.search);
  expect(email.text).toContain(site + "/desabonnement" + url.search);
  const subscribed = async name => (await reader(name).query(settings.preferences, { seriesId })).subscribed;
  await t.fetch(path);
  expect(await subscribed("bob")).toBe(true);
  expect((await t.fetch(path, { method: "POST" })).status).toBe(204);
  expect(await subscribed("bob")).toBe(false);
  expect(await subscribed("camille")).toBe(true);
  await bell("bob");
  const response = await t.fetch(path + "&form=1", { method: "POST" });
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(site + "/desabonnement?termine=oui");
  expect(await subscribed("bob")).toBe(true);
});

test("une sortie programmée sélectionne les cloches à la parution, sans alerter lors d’une correction", async () => {
  const { t, follow, bell, publish, flush, sent } = await setup();
  const publishAt = Date.now() + 60_000;
  await publish(publishAt);
  await follow("bob");
  await bell("bob");
  await follow("camille");
  await flush();
  expect(sent()).toEqual([]);
  jest.setSystemTime(publishAt);
  await flush();
  expect(sent().map(e => e.to)).toEqual(["bob@example.org"]);
  const publicationId = await t.run(async ctx => (await ctx.db.query("publications").unique())._id);
  jest.setSystemTime(publishAt + 5);
  await bell("camille");
  await t.mutation(internal.comicNotifications.deliver, { publicationId, source: "series", updatedAt: Date.now(), cursor: null });
  await flush();
  expect(sent()).toHaveLength(1);
});

test("l’authentification est prioritaire et les alertes en excès sont réévaluées le lendemain", async () => {
  const { t, follow, bell, publish, flush, sent } = await setup();
  const day = Math.floor(Date.now() / dayMs);
  await t.run(ctx => ctx.db.insert("emailUsage", { day, count: 78 }));
  const auth = { to: "alice@example.org", from, url: site + "/reset-password" };
  await t.action(internal.sendEmails.sendResetPasswordEmail, auth);
  for (const name of ["bob", "camille", "david"]) {
    await follow(name);
    await bell(name);
  }
  await publish();
  await flush();
  expect(sent()).toHaveLength(2);
  expect(sent()[0].subject).toContain("mot de passe");
  await t.action(internal.sendEmails.sendVerificationEmail, { ...auth, token: "abc" });
  expect(sent()).toHaveLength(3);
  expect(sent()[2].subject).toContain("Vérifiez");
  expect(await t.run(async ctx => (await ctx.db.query("emailUsage").unique()).count)).toBe(81);
  const remaining = ["bob", "camille", "david"].filter(name => user(name).email !== sent()[1].to);
  await bell(remaining[0], false);
  jest.setSystemTime((day + 1) * dayMs + 120_000);
  await flush();
  expect(sent()).toHaveLength(4);
  expect(sent()[3].to).toBe(user(remaining[1]).email);
});

test("le plafond mensuel couvre 31 jours et un mauvais plafond suspend uniquement les alertes", async () => {
  const { t, follow, bell, publish, flush, sent } = await setup();
  await follow("bob");
  await bell("bob");
  const day = Math.floor(Date.now() / dayMs);
  await t.run(ctx => ctx.db.insert("emailUsage", { day: day - 30, count: 2400 }));
  await publish();
  await flush();
  expect(sent()).toHaveLength(0);
  jest.setSystemTime((day + 1) * dayMs + 120_000);
  await flush();
  expect(sent()).toHaveLength(1);
  process.env.CHAPTER_EMAIL_MONTHLY_LIMIT = "invalide";
  await publish();
  await flush();
  expect(sent()).toHaveLength(1);
  jest.setSystemTime((day + 2) * dayMs + 120_000);
  await flush();
  expect(sent()).toHaveLength(1);
});

test("les comptes supprimés, les chapitres retirés et les adresses non vérifiées sont exclus avant envoi", async () => {
  const { t, follow, bell, publish, flush, sent, reader, seriesId } = await setup();
  for (const name of ["bob", "camille"]) {
    await follow(name);
    await bell(name);
  }
  const { publicationId } = await publish();
  await t.mutation(internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null });
  await t.run(ctx => ctx.db.patch(publicationId, { isPrivate: true }));
  await flush();
  expect(sent()).toHaveLength(0);
  await publish();
  await t.mutation(internal.chapterAlerts.removeUser, { userId: "bob" });
  expect((await reader("bob").query(settings.preferences, { seriesId })).subscribed).toBe(false);
  authComponent.getAnyUserById.mockResolvedValue(user("unverified"));
  await flush();
  expect(sent()).toHaveLength(0);
});

test("une série populaire respecte la réserve sur plusieurs pages de lecteurs et ne renvoie aucun doublon", async () => {
  const { t, seriesId, publish, flush, sent } = await setup();
  await t.run(async ctx => {
    for (let i = 0; i < 95; i++) {
      await ctx.db.insert("seriesLikes", {
        userId: "reader-" + i, seriesId, chapterEmail: { since: Date.now(), token: crypto.randomUUID() },
      });
    }
  });
  const { publicationId } = await publish();
  await flush();
  expect(sent()).toHaveLength(80);
  const notices = await t.run(ctx => ctx.db.query("comicNotifications").collect());
  expect(notices).toHaveLength(95);
  expect(notices.filter(row => row.emailQueued)).toHaveLength(80);
  await t.mutation(internal.comicNotifications.deliver, { publicationId, source: "series", cursor: null });
  jest.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
  await flush();
  expect(sent()).toHaveLength(95);
  expect(new Set(sent().map(e => e.to)).size).toBe(95);
});
