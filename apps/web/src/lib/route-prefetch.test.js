import { expect, jest, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { getFunctionName } from "convex/server";
import { prefetchLifetime } from "./comic/route-lists";
import { createPrivatePrefetch } from "./route-prefetch";

function setup() {
  const active = new Map();
  const client = {
    watchQuery(query, args) {
      return {
        onUpdate(callback) {
          active.set(callback, [getFunctionName(query), args]);
          return () => active.delete(callback);
        },
        localQueryResult: () => undefined,
      };
    },
  };
  const queries = new QueryClient();
  return { queries, active, prefetch: createPrivatePrefetch(client, queries) };
}

test("un survol privé requiert une session et les abonnements expirent sans se multiplier", () => {
  jest.useFakeTimers();
  const { active, prefetch } = setup();
  try {
    function hover() {
      prefetch.creations();
      prefetch.settings();
      prefetch.notifications();
    }
    hover();
    expect(active.size).toBe(0);
    prefetch.setOwner("alice");
    hover();
    jest.advanceTimersByTime(500);
    hover();
    const first = (numItems) => ({ paginationOpts: { cursor: null, numItems } });
    expect([...active.values()]).toEqual([
      ["comicCreations:countMine", {}],
      ["comicSeries:listMine", first(12)],
      ["comicProjects:studioList", first(64)],
      ["auth:getCurrentUser", {}],
      ["comicNotifications:listMine", first(20)],
    ]);
    jest.advanceTimersByTime(prefetchLifetime - 1);
    expect(active.size).toBe(5);
    jest.advanceTimersByTime(1);
    expect(active.size).toBe(0);
  } finally {
    prefetch.setOwner(undefined);
    jest.useRealTimers();
  }
});

test("changer de compte ferme les abonnements et retire les miniatures du compte précédent", () => {
  const { active, queries, prefetch } = setup();
  const thumbnail = ["project-thumbnail", "alice", "project", 1];
  try {
    queries.setQueryData(thumbnail, "image");
    queries.setQueryData(["catalogue"], "public");
    prefetch.setOwner("alice");
    prefetch.creations();
    prefetch.setOwner("bob");
    expect(active.size).toBe(0);
    expect(queries.getQueryData(thumbnail)).toBeUndefined();
    expect(queries.getQueryData(["catalogue"])).toBe("public");
    prefetch.creations();
    expect(active.size).toBe(3);
    prefetch.setOwner(undefined);
    prefetch.settings();
    expect(active.size).toBe(0);
  } finally {
    prefetch.setOwner(undefined);
    queries.clear();
  }
});
