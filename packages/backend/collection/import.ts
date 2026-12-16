// Depuis packages/backend : bun collection/import.ts <ID Better Auth> "<nom du compte>"
// Pour les webtoons, ajouter --webtoons <dossier fourni par render-webtoons.ts>.
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import type { FunctionReturnType } from "convex/server";
import { layerBase, newPage } from "../../../apps/web/src/lib/comic/model";
import { decodeComicFile, encodeComicFile } from "../../../apps/web/src/lib/comic/project-file";
import type { internal } from "../convex/_generated/api";
import { filenames, pageSize, publications } from "./manifest";

const [, , ownerId, expectedName] = process.argv;
const flag = process.argv.indexOf("--webtoons");
const dir = flag === -1 ? undefined : process.argv[flag + 1];
if (flag !== -1 && !dir) throw new Error("Indiquez le répertoire des chapitres exportés.");
const dryRun = ownerId === "--check";
if (!dryRun && (!ownerId || !expectedName || !process.env.CONVEX_DEPLOYMENT?.startsWith("dev:"))) {
  throw new Error("Indiquez un ID et un nom de compte sur le déploiement de développement.");
}

async function buildFile(name: string) {
  const image = await readFile(new URL(`./images/${name.replace(/\.comic$/, ".webp")}`, import.meta.url));
  const source = new Blob([image], { type: "image/webp" });
  if (!name.endsWith(".comic")) return source;
  const story = publications.find(({ slug }) => `${slug}.comic` === name);
  if (!story) throw new Error(`Publication inconnue pour ${name}`);
  const page = newPage("Page 1", pageSize);
  page.layers.push({
    ...layerBase(story.title, { x: 0, y: 0, ...pageSize }),
    kind: "image", source, fit: "cover", radius: 0,
  });
  const project = encodeComicFile({ title: story.title, pages: [page] });
  await decodeComicFile(project);
  return project;
}

function runImport(step: "prepare" | "publish", files?: Record<string, string>) {
  const result = execFileSync("bunx", [
    "--bun", "convex", "run", `comics/importCollection:${step}`, JSON.stringify({ ownerId, expectedName, sequences, files }),
  ], { encoding: "utf8" });
  return JSON.parse(result);
}

const blobs = new Map<string, Blob>();
const sequences = dir ? await (await import("./episode-files")).buildEpisodes(dir, blobs) : undefined;
if (!sequences) {
  for (const name of filenames) blobs.set(name, await buildFile(name));
}
if (dryRun) {
  console.log(`${blobs.size} fichiers prêts, dont ${sequences ? Object.keys(sequences).length : publications.length} projets relus.`);
  process.exit(0);
}

const { imported, uploads }: FunctionReturnType<typeof internal.comics.importCollection.prepare> = runImport("prepare");
if (imported) {
  console.log("Collection déjà publiée sur ce compte. Aucun changement.");
  process.exit(0);
}
const files: Record<string, string> = {};
for (let i = 0; i < uploads.length; i += 4) {
  await Promise.all(uploads.slice(i, i + 4).map(async ({ name, url }) => {
    const body = blobs.get(name);
    if (!body) throw new Error(`Fichier absent : ${name}`);
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": body.type }, body });
    if (!response.ok) throw new Error(`Envoi de ${name} impossible (${response.status})`);
    files[name] = (await response.json()).storageId;
  }));
}
console.log(runImport("publish", files));
