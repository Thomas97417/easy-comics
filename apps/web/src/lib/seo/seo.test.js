import { expect, test } from "bun:test";
import { seriesTags } from "@my-better-t-app/backend/series-tags";
import { JSDOM } from "jsdom";
import { Route as tagRoute } from "../../routes/tags.$slug";
import { Route as collectionsRoute } from "../../routes/tags.index";
import { tagPath, tagSlug } from "../comic/tag-directory";
import { chapterMetadata, creatorMetadata, seriesMetadata } from "./catalog";
import { discoverMetadata } from "./discover";
import { publicHead } from "./head";
import { sitemapPaths, sitemapXml } from "./sitemap";
import { tagDescriptions } from "./tag-descriptions";

const origin = "https://trame.example";
const match = { context: { siteOrigin: origin, unmatchedPath: false }, status: "success" };
const creator = { _id: "a1", name: "Alice", chapterCount: 1, bio: "Plume et encre" };
const series = { _id: "s2", title: "Décollage", chapterCount: 1, description: "", creator };
const story = {
  _id: "p3", title: "L’envol", description: "", publishedAt: 1710000000000, cover: "https://images.example/cover.webp",
  series: { ...series, chapter: 1 }, creator, pageCount: 3,
};

test("chapitre, série et profil partagent les mêmes URL canoniques et les mêmes liens JSON-LD", () => {
  const chapter = publicHead(match, chapterMetadata(origin, story));
  const collection = publicHead(match, seriesMetadata(origin, series));
  const profile = publicHead(match, creatorMetadata(origin, creator));
  const json = (head) => JSON.parse(head.scripts[0].children);
  const meta = (key) => chapter.meta.find((tag) => (tag.name ?? tag.property) === key).content;

  expect(chapter.links).toEqual([{ rel: "canonical", href: origin + "/publications/p3" }]);
  expect(meta("og:url")).toBe(chapter.links[0].href);
  expect(meta("og:image")).toBe(story.cover);
  expect(meta("twitter:image")).toBe(story.cover);
  expect(meta("description")).toContain("chapitre 1");
  expect(json(chapter).isPartOf.url).toBe(collection.links[0].href);
  expect(json(chapter).author.url).toBe(profile.links[0].href);
  expect(json(collection).author).toEqual(json(profile).mainEntity);
  expect(json(profile).description).toBe(creator.bio);
  expect(json(chapter).datePublished).toBe(new Date(story.publishedAt).toISOString());
});

test("les textes des membres ne peuvent pas fermer le script et les descriptions restent lisibles", () => {
  const title = "A</script><script>alert(1)</script>";
  const description = "  Mot   et\n image  ".repeat(20);
  const { meta, scripts } = publicHead(match, chapterMetadata(origin, { ...story, title, description }));
  const text = meta.find((tag) => tag.name === "description").content;
  expect(text).toStartWith("Mot et image Mot");
  expect(text).toEndWith("…");
  expect(text.length).toBeLessThanOrEqual(165);
  expect(scripts[0].children).not.toContain("<");
  expect(JSON.parse(scripts[0].children).name).toBe(title);
});

test("le catalogue ignore les paramètres étrangers et les pages en erreur gardent le noindex parent", () => {
  const page = discoverMetadata({ vue: "series", periode: "global", source: "partage" });
  expect(publicHead(match, page).links[0].href).toBe(origin + "/decouvrir?vue=series");
  expect(publicHead({ ...match, context: { ...match.context, unmatchedPath: true } }, page)).toEqual({});
  expect(publicHead({ ...match, status: "error" }, page)).toEqual({});
});

test("Collections conserve /tags comme adresse canonique et de partage", () => {
  const { meta, scripts, links } = collectionsRoute.options.head({ match });
  const title = meta.find(entry => entry.title).title;
  expect(title).toStartWith("Collections");
  expect(links).toEqual([{ rel: "canonical", href: origin + "/tags" }]);
  expect(meta.find(entry => entry.property === "og:url").content).toBe(origin + "/tags");
  expect(JSON.parse(scripts[0].children)).toMatchObject({ name: title, url: origin + "/tags" });
});

test("chaque page de tag conserve sa description unique dans les métadonnées et le JSON-LD", async () => {
  expect(Object.keys(tagDescriptions).sort()).toEqual([...seriesTags].sort());
  const queryClient = { fetchQuery: async () => ({ page: [series] }) };
  const descriptions = new Set();
  for (const tag of seriesTags) {
    const loaderData = await tagRoute.options.loader({
      params: { slug: tagSlug(tag) }, context: { ...match.context, queryClient },
    });
    const text = tagDescriptions[tag];
    expect(text.trim().length).toBeGreaterThan(0);
    expect(loaderData.description).toBe(text);
    const { meta, scripts, links } = tagRoute.options.head({ match, loaderData });
    expect(links[0].href).toBe(origin + tagPath(tag));
    for (const name of ["description", "og:description", "twitter:description"]) {
      expect(meta.find(entry => (entry.name ?? entry.property) === name).content).toBe(text);
    }
    expect(JSON.parse(scripts[0].children).description).toBe(text);
    descriptions.add(text);
  }
  expect(descriptions.size).toBe(seriesTags.length);
});

test("le sitemap déduplique les séries et créateurs entre les lots, y compris les chapitres sans série", async () => {
  const chapter = { _id: "p1", seriesId: "s1", creatorId: "c1" };
  const paths = await sitemapPaths(async (cursor) => cursor === null
    ? { page: [chapter], next: "suite" }
    : { page: [{ ...chapter, _id: "p2" }, { _id: "p3", creatorId: "c1" }], next: null }, ["Shōnen", "Action"]);
  const xml = sitemapXml(origin, paths, null);
  const dom = new JSDOM(xml, { contentType: "application/xml" });
  const urls = Array.from(dom.window.document.querySelectorAll("loc"), (el) => el.textContent);
  expect(urls).toEqual([
    "/", "/atelier", "/decouvrir", "/decouvrir?vue=series", "/decouvrir?vue=createurs",
    "/decouvrir?vue=createurs&periode=global", "/tags", "/terms", "/policy", "/tags/shonen", "/tags/action",
    "/publications/p1", "/createurs/c1", "/series/s1", "/publications/p2", "/publications/p3",
  ].map((path) => origin + path));
  dom.window.close();
});

test("au-delà de 50 000 URL le sitemap référence chaque fichier dans un index", () => {
  const paths = Array.from({ length: 50_001 }, (_, i) => "/publications/" + i);
  const index = sitemapXml(origin, paths, null);
  expect(index).toContain("<sitemapindex");
  expect(index).toContain("/sitemap.xml?part=2");
  const last = sitemapXml(origin, paths, "2");
  expect(last).toContain("/publications/50000");
  expect(last).not.toContain("/publications/49999");
  expect(sitemapXml(origin, paths, "3")).toBeNull();
});
