import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useMutation } from "convex/react";
import { useMemo } from "react";
import { sha256 } from "@/lib/sha256";

const visitorStorageKey = "trame:chapter-view-visitor";
const visibleRatio = 0.01;

function getOrCreateVisitorId() {
  const saved = window.localStorage.getItem(visitorStorageKey);
  if (saved) return saved;
  const visitorId = crypto.randomUUID();
  window.localStorage.setItem(visitorStorageKey, visitorId);
  return visitorId;
}

async function chapterVisitorKey(publicationId: Id<"publications">) {
  const locks = window.navigator.locks;
  const visitorId = locks
    ? await locks.request(visitorStorageKey, getOrCreateVisitorId)
    : getOrCreateVisitorId();
  // Chaque chapitre reçoit une clé différente pour le même navigateur.
  return sha256(`${publicationId}:${visitorId}`);
}

// Les changements de page en vol sont regroupés. Seule la page visible la plus
// avancée est utile, et une fin de lecture ne doit pas être perdue pendant l’envoi.
function reporter(
  publicationId: Id<"publications">,
  previousId: Id<"publications"> | undefined,
  record: ReturnType<typeof useMutation<typeof api.comicViews.record>>,
) {
  let visible = -1;
  let sent = -1;
  let last: number | undefined;
  let pending = false;
  let done = false;
  let visitorKey: string | undefined;

  async function send() {
    if (done || visible < 0 || (visible <= sent && last === undefined)) return;
    // Placer la fin dans la file Convex avant l’ouverture de la suite, même si
    // la première mutation n’a pas encore reçu de réponse.
    if (pending && (last === undefined || sent < 0)) return;
    pending = true;
    const before = sent;
    let finished = false;
    try {
      visitorKey ??= await chapterVisitorKey(publicationId);
      const previous = sent < 0 && previousId
        ? { publicationId: previousId, visitorKey: await chapterVisitorKey(previousId) } : undefined;
      const page = last ?? visible;
      finished = last !== undefined;
      sent = page;
      done = finished;
      await record({ publicationId, visitorKey, page, ...(finished && { finished }), ...(previous && { previous }) });
    } catch {
      // Le stockage ou le réseau peuvent être indisponibles. Réessayer au prochain geste.
      if (done === finished) {
        done = false;
        sent = before;
      }
      return;
    } finally {
      pending = false;
    }
    if (!done && visible > sent) void send();
  }

  function trackView(image: HTMLImageElement | null) {
    if (!image || done || typeof IntersectionObserver === "undefined") return;
    const page = Number(image.closest<HTMLElement>("[data-page]")?.dataset.page ?? 0);
    if (page <= sent) return;
    let inView = false;
    const report = () => {
      if (!inView || document.visibilityState !== "visible" || !image.isConnected || !image.complete || !image.naturalWidth) return;
      visible = Math.max(visible, page);
      void send();
      stop();
    };
    const observer = new IntersectionObserver(entries => {
      const entry = entries[entries.length - 1];
      inView = entry.isIntersecting && entry.intersectionRatio >= visibleRatio;
      report();
    }, { threshold: visibleRatio });
    function stop() {
      observer.disconnect();
      image?.removeEventListener("load", report);
      document.removeEventListener("visibilitychange", report);
    }
    observer.observe(image);
    image.addEventListener("load", report);
    document.addEventListener("visibilitychange", report);
    return stop;
  }

  function finish(page: number) {
    last = page;
    void send();
  }
  return { trackView, finish };
}

export function useChapterView(publicationId: Id<"publications">, previousId?: Id<"publications">) {
  const record = useMutation(api.comicViews.record);
  return useMemo(() => reporter(publicationId, previousId, record), [publicationId, previousId, record]);
}
