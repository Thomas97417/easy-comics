import { z } from "zod";
import { imageTypes, maxImageBytes } from "../../storage/image";
import { providerTimeout, type DirectDrawing } from "../../storage/directRequest";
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

export function storeRouterImage(ctx: ActionCtx, owner: string, source: string) {
  return storeIllustration(ctx, owner, source, false);
}

export function storeDirectImage(ctx: ActionCtx, owner: string, drawing: DirectDrawing) {
  return storeIllustration(ctx, owner, JSON.stringify(drawing), true);
}

async function storeIllustration(ctx: ActionCtx, owner: string, body: string, direct: boolean): Promise<FileId> {
  const key = objectKey(folders.agent(owner));
  const digest = await sha256(body);
  const url = await workerLink(key, "POST", direct ? { drawingHash: digest } : { importHash: digest });
  let status: number | undefined;
  try {
    const response = await fetch(url, {
      method: "POST", body, redirect: "error", signal: AbortSignal.timeout(direct ? providerTimeout + 15_000 : 45_000),
    });
    if (response.status !== 201) {
      status = Number(response.headers.get("X-Provider-Status")) || undefined;
      throw new Error("Échec du traitement R2.");
    }
    const info = imported.parse(await response.json());
    return await ctx.runMutation(internal.files.storage.register, { key, info });
  } catch {
    // Conserver la réservation d'un appel payant jusqu'à expiration de son POST signé.
    await ctx.scheduler.runAfter(direct ? 310_000 : 60_000, internal.files.storage.erase, { key });
    throw Object.assign(new Error("Impossible de conserver l’illustration."), { status });
  }
}
