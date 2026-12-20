import { spyOn } from "bun:test";
import { internal } from "../convex/_generated/api";
import * as storage from "../convex/files/storage";
import { sha256 } from "../storage/signature";
import { origin, secret } from "./bucket";

const objects = new Map();

export function setupObjects() {
  process.env.FILES_URL = origin;
  process.env.FILES_SECRET = secret;
  objects.clear();
}

async function object(blob) {
  const key = "files/" + crypto.randomUUID();
  objects.set(key, blob);
  return { key, info: { size: blob.size, contentType: blob.type, sha256: await sha256(blob) } };
}

export async function seedFile(ctx, blob) {
  const { key, info } = await object(blob);
  return ctx.db.insert("r2Files", { key, ...info });
}

export async function testBlob(ctx, id) {
  const file = await ctx.db.get(id);
  return file ? objects.get(file.key) : null;
}

export function publicUrl(ctx, id) {
  return storage.fileUrl(ctx, id, true);
}

// L’agent simule déjà fetch pour les appels aux modèles. Isoler les objets de ces
// appels et conserver les vraies requêtes et mutations de métadonnées.
export function mockObjectTransfers() {
  spyOn(storage, "storeFile").mockImplementation(async (ctx, blob) =>
    ctx.runMutation(internal.files.storage.register, await object(blob)));
  spyOn(storage, "readFile").mockImplementation(async (ctx, id) => {
    const url = await storage.resolveFile(ctx, id);
    return url ? objects.get(new URL(url).pathname.slice(1)) : null;
  });
}
