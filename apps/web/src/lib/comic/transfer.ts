import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { env } from "@my-better-t-app/env/web";
import { authClient } from "@/lib/auth-client";
import { sha256 } from "@/lib/sha256";
import { ComicRequestError } from "./errors";

export async function request(path: string, params: Record<string, string>, options: RequestInit = {}) {
  const { data } = await authClient.convex.token({ fetchOptions: { throw: false } });
  if (!data?.token) throw new ComicRequestError("Connectez-vous pour continuer.", 401);
  const url = new URL(path, import.meta.env.DEV ? window.location.origin : env.VITE_CONVEX_SITE_URL);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${data.token}` },
  });
  if (!response.ok) {
    const result = await response.json().catch(() => undefined);
    throw new ComicRequestError(result?.error ?? "Le serveur n’a pas pu traiter ce projet. Réessayez.", response.status);
  }
  return response;
}

// Le jeton Convex reste sur le domaine de l’application. Chaque PUT signé est
// limité à un objet, son empreinte, son type MIME et sa taille.
export async function uploadFiles(purpose: "draft" | "publication" | "agent" | "thumbnail", blobs: Blob[], draftKey?: string) {
  const files = [];
  for (const blob of blobs) files.push({ size: blob.size, contentType: blob.type, sha256: await sha256(blob) });
  const result = await request("/comics/upload", {}, { method: "POST", body: JSON.stringify({ purpose, files, draftKey }) });
  const { uploads }: { uploads: { id: Id<"r2Files">; url: string }[] } = await result.json();
  if (!Array.isArray(uploads) || uploads.length !== blobs.length) throw new Error("Envoi incomplet.");
  for (let i = 0; i < uploads.length; i += 4) {
    await Promise.all(uploads.slice(i, i + 4).map(async ({ url }, offset) => {
      const transfer = await fetch(url, { method: "PUT", body: blobs[i + offset], credentials: "omit", redirect: "error" });
      if (!transfer.ok) throw new ComicRequestError("Envoi du fichier impossible. Réessayez.", transfer.status);
    }));
  }
  return uploads.map(item => item.id);
}
