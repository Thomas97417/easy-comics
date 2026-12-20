import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import { encodeComicFile, decodeComicFile } from "../../../apps/web/src/lib/comic/project-file";
import { sampleEpisode } from "../../../apps/web/src/lib/comic/webtoons/stories";
import { flattenLayers } from "../../../apps/web/src/lib/comic/layer-stack";
import { edition, type SequenceMetadata } from "./editions";
import { maxPublicationPageSize } from "../comic-file";
import { webtoonSamples } from "./webtoons";

async function jpeg(path: string, size?: { width: number; height: number }) {
  const data = await readFile(path);
  const { width, height, format } = await sharp(data).metadata();
  if (format !== "jpeg" || data.length > maxPublicationPageSize ||
    (size && (width !== size.width || height !== size.height))) {
    throw new Error("Image de publication invalide " + path);
  }
  return new Blob([data], { type: "image/jpeg" });
}

export async function buildEpisodes(dir: string, blobs: Map<string, Blob>) {
  const sequences: SequenceMetadata = {};
  for (const story of webtoonSamples) {
    const comic = sampleEpisode(story);
    // Inclure l’illustration dans le projet pour que l’auteur conserve un
    // original autonome, y compris si l’exemple disparaît de l’application.
    const path = join(import.meta.dirname, "../../../apps/web/public", story.art);
    const art = new Blob([await readFile(path)], { type: "image/webp" });
    for (const page of comic.pages) {
      for (const layer of flattenLayers(page.layers)) {
        if (layer.kind === "image") layer.source = art;
      }
    }
    const archive = encodeComicFile(comic);
    const { pages } = await decodeComicFile(archive);
    blobs.set(story.slug + ".comic", archive);
    sequences[story.slug] = pages.map(({ height, gapAfter, layers }) => ({
      height, gapAfter: gapAfter ?? 0,
      alt: flattenLayers(layers).map((layer) => "text" in layer ? layer.text : layer.name).join(" "),
    }));
  }
  for (const { cover, pages, pageInfo } of edition(sequences).publications) {
    blobs.set(cover, await jpeg(join(dir, cover)));
    for (const [i, name] of pages.entries()) {
      blobs.set(name, await jpeg(join(dir, name), pageInfo[i]));
    }
  }
  return sequences;
}
