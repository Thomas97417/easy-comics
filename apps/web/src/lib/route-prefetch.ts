import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { QueryClient } from "@tanstack/react-query";
import type { ConvexReactClient, Watch } from "convex/react";
import { notifications, ownSeries, prefetchLifetime, studioProjects } from "./comic/route-lists";

// Conserver uniquement les abonnements Convex. Les composants peuvent les reprendre
// même si le serveur n'a pas encore répondu au moment du clic.
export function createPrivatePrefetch(client: ConvexReactClient, queries: QueryClient) {
  let owner: string | undefined;
  const pending = new Map<string, { dispose: () => void; renew: () => void }>();

  function keep<T>(key: string, watch: Watch<T>, onReady?: (value: T) => void) {
    const previous = pending.get(key);
    if (previous) return previous.renew();
    function read() {
      try {
        const value = watch.localQueryResult();
        if (value === undefined || !onReady) return;
        onReady(value);
        onReady = undefined;
      } catch {
        // Une erreur de préchargement ne doit pas interrompre la navigation.
        dispose();
      }
    }
    const unsubscribe = watch.onUpdate(read);
    let timer = setTimeout(dispose, prefetchLifetime);
    function renew() {
      clearTimeout(timer);
      timer = setTimeout(dispose, prefetchLifetime);
    }
    function dispose() {
      clearTimeout(timer);
      unsubscribe();
      pending.delete(key);
    }
    pending.set(key, { dispose, renew });
    read();
  }

  return {
    setOwner(userId: string | undefined) {
      if (userId === owner) return;
      for (const { dispose } of pending.values()) dispose();
      if (owner) queries.removeQueries({ queryKey: ["project-thumbnail", owner] });
      owner = userId;
    },
    creations() {
      if (!owner) return;
      const userId = owner;
      keep("counts", client.watchQuery(api.comicCreations.countMine, {}));
      keep("series", client.watchQuery(ownSeries.query, ownSeries.page({})));
      keep("projects", client.watchQuery(studioProjects.query, studioProjects.page({})), ({ page }) => {
        void import("./comic/thumbnail").then(({ prefetchThumbnails }) => {
          if (owner === userId) prefetchThumbnails(queries, client, userId, page);
        }).catch(() => undefined);
      });
    },
    notifications() {
      if (owner) keep("notifications", client.watchQuery(notifications.query, notifications.page({})));
    },
    settings() {
      if (owner) keep("user", client.watchQuery(api.auth.getCurrentUser, {}));
    },
  };
}
