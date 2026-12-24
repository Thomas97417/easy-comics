import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { tagPath } from "@/lib/comic/tag-directory";
import { chapterPath, creatorPath, seriesPath } from "./catalog";
import { discoverPages } from "./discover";

type Batch = FunctionReturnType<typeof api.comicPublications.sitemap>;

export async function sitemapPaths(read: (cursor: string | null) => Promise<Batch>, tags: Iterable<SeriesTag> = []) {
  const paths = new Set(["/", "/atelier", ...discoverPages.map(({ path }) => path), "/tags", "/terms", "/policy"]);
  for (const tag of tags) paths.add(tagPath(tag));
  let cursor: string | null = null;
  do {
    const { page, next } = await read(cursor);
    for (const { _id, seriesId, creatorId } of page) {
      paths.add(chapterPath(_id));
      paths.add(creatorPath(creatorId));
      if (seriesId) paths.add(seriesPath(seriesId));
    }
    cursor = next;
  } while (cursor !== null);
  return [...paths];
}

const limit = 50_000;

export function sitemapXml(origin: string, paths: string[], part: string | null) {
  const count = Math.ceil(paths.length / limit);
  const index = count > 1 && part === null;
  const number = part === null ? 1 : Number(part);
  if (!Number.isInteger(number) || number < 1 || number > count) return null;

  const entries = index
    ? Array.from({ length: count }, (_, i) => `/sitemap.xml?part=${i + 1}`)
    : paths.slice((number - 1) * limit, number * limit);
  const root = index ? "sitemapindex" : "urlset";
  const tag = index ? "sitemap" : "url";
  const items = entries.map((path) => {
    const url = new URL(path, origin).href.replaceAll("&", "&amp;").replaceAll("'", "&apos;");
    return `<${tag}><loc>${url}</loc></${tag}>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${items.join("\n")}
</${root}>`;
}
