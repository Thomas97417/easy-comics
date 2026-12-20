import { z } from "zod";
import { imageTypes, maxImageBytes } from "../../storage/image";
import { sha256 } from "../../storage/signature";
import { internal } from "../_generated/api";
import type { ActionCtx } from "../_generated/server";
import type { FileId } from "./model";
import { folders, objectKey } from "./paths";
import { workerLink } from "./storage";

const imported = z.object({
  size: z.number().int().positive().max(maxImageBytes),
  contentType: z.enum(imageTypes),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});

export async function storeRouterImage(ctx: ActionCtx, owner: string, source: string): Promise<FileId> {
  const key = objectKey(folders.agent(owner));
  const url = await workerLink(key, "POST", { importHash: await sha256(source) });
  try {
    const response = await fetch(url, {
      method: "POST", body: source, redirect: "error", signal: AbortSignal.timeout(45_000),
    });
    if (response.status !== 201) throw new Error("Import R2 impossible.");
    const info = imported.parse(await response.json());
    return await ctx.runMutation(internal.files.storage.register, { key, info });
  } catch {
    // Une coupure peut survenir après le PUT et avant la réception des métadonnées.
    await ctx.scheduler.runAfter(60_000, internal.files.storage.erase, { key });
    throw new Error("Impossible de conserver l’illustration.");
  }
}
