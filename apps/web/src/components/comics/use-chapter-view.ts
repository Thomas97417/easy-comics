import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useMutation } from "convex/react";
import { useCallback, useRef } from "react";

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
  const input = new TextEncoder().encode(`${publicationId}:${visitorId}`);
  const digest = await crypto.subtle.digest("SHA-256", input);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function useChapterView(publicationId: Id<"publications">) {
  const recordView = useMutation(api.comicViews.record);
  const reported = useRef<Id<"publications"> | null>(null);

  return useCallback((image: HTMLImageElement | null) => {
    if (!image || reported.current === publicationId || typeof IntersectionObserver === "undefined") return;
    let visible = false;

    const report = () => {
      if (
        !visible || document.visibilityState !== "visible" || !image.isConnected ||
        !image.complete || image.naturalWidth === 0 || reported.current === publicationId
      ) return;

      reported.current = publicationId;
      void chapterVisitorKey(publicationId)
        .then((visitorKey) => recordView({ publicationId, visitorKey }))
        .then(stopObserving)
        .catch(() => {
          if (reported.current === publicationId) reported.current = null;
        });
    };

    const observer = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      visible = entry.isIntersecting && entry.intersectionRatio >= visibleRatio;
      report();
    }, { threshold: visibleRatio });
    const stopObserving = () => {
      observer.disconnect();
      image.removeEventListener("load", report);
      document.removeEventListener("visibilitychange", report);
    };

    observer.observe(image);
    image.addEventListener("load", report);
    document.addEventListener("visibilitychange", report);
    return stopObserving;
  }, [publicationId, recordView]);
}
