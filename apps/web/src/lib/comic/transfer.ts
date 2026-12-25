import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { env } from "@my-better-t-app/env/web";
import { authClient } from "@/lib/auth-client";
import { sha256 } from "@/lib/sha256";
import { ComicRequestError } from "./errors";

type RetryNotice = (waiting: boolean) => void;

async function waitForCapacity(seconds: number, signal?: AbortSignal | null) {
  signal?.throwIfAborted();
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, seconds * 1000);
    function abort() {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}

export async function request(path: string, params: Record<string, string>, options: RequestInit = {}, onRetry?: RetryNotice): Promise<Response> {
  options.signal?.throwIfAborted();
  const { data } = await authClient.convex.token({ fetchOptions: { throw: false } });
  options.signal?.throwIfAborted();
  if (!data?.token) throw new ComicRequestError("Connectez-vous pour continuer.", 401);
  const url = new URL(path, import.meta.env.DEV ? window.location.origin : env.VITE_CONVEX_SITE_URL);
  url.search = new URLSearchParams(params).toString();
  const response = await fetch(url, {
    ...options,
    headers: { Authorization: `Bearer ${data.token}` },
  });
  if (!response.ok) {
    // Un 429 explicite précède tout traitement côté Convex. Une seule reprise,
    // avec les mêmes fichiers, sans rejouer un POST dont l’issue serait incertaine.
    const seconds = response.status === 429 && onRetry ? Number(response.headers.get("Retry-After")) : 0;
    if (onRetry && seconds > 0 && seconds <= 60) {
      onRetry(true);
      await waitForCapacity(seconds, options.signal);
      onRetry(false);
      return request(path, params, options);
    }
    const result = await response.json().catch(() => undefined);
    throw new ComicRequestError(result?.error ?? "Le serveur n’a pas pu traiter ce projet. Réessayez.", response.status);
  }
  return response;
}

export type UploadProgress =
  | { phase: "checking" | "uploading"; completed: number; total: number }
  | { phase: "reserving" | "waiting" };

type UploadTracking = {
  signal?: AbortSignal;
  onProgress?: (progress: UploadProgress) => void;
};

// Le jeton Convex reste sur le domaine de l’application. Chaque PUT signé est
// limité à un objet, son empreinte, son type MIME et sa taille.
export async function uploadFiles(
  purpose: "draft" | "publication" | "agent" | "thumbnail", blobs: Blob[], draftKey?: string,
  { signal, onProgress }: UploadTracking = {},
) {
  const files = [];
  const total = blobs.length;
  onProgress?.({ phase: "checking", completed: 0, total });
  for (const blob of blobs) {
    signal?.throwIfAborted();
    files.push({ size: blob.size, contentType: blob.type, sha256: await sha256(blob) });
    onProgress?.({ phase: "checking", completed: files.length, total });
  }
  onProgress?.({ phase: "reserving" });
  const result = await request("/comics/upload", {}, {
    method: "POST", body: JSON.stringify({ purpose, files, draftKey }), signal,
  }, onProgress && (waiting => onProgress({ phase: waiting ? "waiting" : "reserving" })));
  const { uploads }: { uploads: { id: Id<"r2Files">; url: string }[] } = await result.json();
  if (!Array.isArray(uploads) || uploads.length !== blobs.length) throw new Error("Envoi incomplet.");
  let completed = 0;
  onProgress?.({ phase: "uploading", completed, total });
  for (let i = 0; i < uploads.length; i += 4) {
    await Promise.all(uploads.slice(i, i + 4).map(async ({ url }, offset) => {
      const transfer = await fetch(url, { method: "PUT", body: blobs[i + offset], credentials: "omit", redirect: "error", signal });
      if (!transfer.ok) throw new ComicRequestError("Envoi du fichier impossible. Réessayez.", transfer.status);
      completed++;
      onProgress?.({ phase: "uploading", completed, total });
    }));
  }
  return uploads.map(item => item.id);
}
