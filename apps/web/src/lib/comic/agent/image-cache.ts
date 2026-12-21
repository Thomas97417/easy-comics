import { QueryObserver, queryOptions, skipToken, type Query, type QueryClient } from "@tanstack/react-query";
import { fetchImage, type FileId } from "./files";

const lifetime = 10 * 60 * 1000;
const maxIdleBytes = 32 * 1024 * 1024;

export type ImageSession = { client: QueryClient; owner: string; sessionId: string };

function scope({ owner, sessionId }: ImageSession) {
  return ["agent-image", owner, sessionId] as const;
}

export function agentImageQuery(session: ImageSession | null, draftKey: string, file: FileId) {
  return queryOptions({
    queryKey: session ? [...scope(session), draftKey, file] : ["agent-image-disabled"],
    queryFn: session ? ({ signal }) => fetchImage(draftKey, file, signal) : skipToken,
    staleTime: Infinity,
    gcTime: session ? lifetime : 0,
    retry: false,
  });
}

// TanStack gère l'expiration. On ne compte ici que les blobs conservés après
// leur dernière utilisation, sans évincer les images encore affichées.
export function watchAgentImages(session: ImageSession, limit = maxIdleBytes) {
  const cache = session.client.getQueryCache();
  const prefix = scope(session);
  const idle = new Map<Query, number>();
  let bytes = 0;
  const unsubscribe = cache.subscribe(({ type, query }) => {
    if (type !== "observerAdded" && type !== "observerRemoved" && type !== "removed" && type !== "updated") return;
    if (!prefix.every((part, i) => query.queryKey[i] === part)) return;
    bytes -= idle.get(query) ?? 0;
    idle.delete(query);
    if (type === "removed" || query.getObserversCount() || !(query.state.data instanceof Blob)) return;
    const size = query.state.data.size;
    if (size > limit) {
      cache.remove(query);
      return;
    }
    idle.set(query, size);
    bytes += size;
    // remove émet à son tour l'événement "removed" qui actualise le compteur.
    for (const [oldest] of idle) {
      if (bytes <= limit) break;
      cache.remove(oldest);
    }
  });
  return () => {
    unsubscribe();
    idle.clear();
    session.client.removeQueries({ queryKey: prefix });
  };
}

// Un téléchargement ou une insertion garde la requête active même si l'aperçu
// est démonté. Seul le départ du dernier lecteur annule le transfert.
export async function readAgentImage(session: ImageSession | null, draftKey: string, file: FileId, signal?: AbortSignal) {
  if (!session) throw new Error("Connectez-vous pour charger cette image.");
  signal?.throwIfAborted();
  const options = agentImageQuery(session, draftKey, file);
  const observer = new QueryObserver(session.client, { ...options, enabled: false });
  const release = observer.subscribe(() => {});
  signal?.addEventListener("abort", release, { once: true });
  try {
    const blob = await session.client.fetchQuery(options);
    signal?.throwIfAborted();
    return blob;
  } finally {
    signal?.removeEventListener("abort", release);
    release();
  }
}
