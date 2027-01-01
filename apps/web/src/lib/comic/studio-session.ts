import { sampleBySlug, type WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";
import { z } from "zod";
import { readLocalValue } from "@/lib/local-storage";
import { mainConversation } from "./agent/notifications";
import type { OwnedSeries } from "./cloud";
import { currentDraftKey, draftStorageKey } from "./storage";

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export type StudioSearch = {
  nouveau?: boolean;
  projet?: string;
  brouillon?: string;
  exemple?: boolean | "apex" | WebtoonSample["slug"];
  webtoon?: boolean;
  serie?: string;
  conversation?: string;
  local?: boolean;
};

export function newChapterSearch(series: Pick<OwnedSeries, "_id" | "webtoon">): StudioSearch {
  return { brouillon: crypto.randomUUID(), serie: series._id, webtoon: series.webtoon };
}

export function validateStudioSearch(search: Record<string, unknown>): StudioSearch {
  const project: StudioSearch = {
    nouveau: undefined,
    projet: typeof search.projet === "string" && search.projet.length <= 64 ? search.projet : undefined,
    brouillon: typeof search.brouillon === "string" && uuid.test(search.brouillon) ? search.brouillon : undefined,
    webtoon: search.webtoon === true ? true : undefined,
    serie: typeof search.serie === "string" && search.serie.length <= 64 ? search.serie : undefined,
    exemple: search.exemple === true || search.exemple === "apex" ? search.exemple : sampleBySlug(search.exemple)?.slug,
    conversation: typeof search.conversation === "string" &&
      (search.conversation === mainConversation || uuid.test(search.conversation)) ? search.conversation : undefined,
    local: search.local === true ? true : undefined,
  };
  // Un lien de projet ou de conversation reste prioritaire sur la création.
  if (search.nouveau === true && !project.projet && !project.brouillon && !project.local && !project.conversation) {
    return { ...project, nouveau: true, exemple: undefined, serie: undefined };
  }
  return project;
}

export function projectKey({ projet, brouillon }: StudioSearch) {
  return projet ? `cloud:${projet}` : brouillon ? draftStorageKey(brouillon) : currentDraftKey;
}

const summary = z.object({
  title: z.string(),
  webtoon: z.boolean().optional(),
  draftKey: z.string(),
  storageKey: z.string(),
  projectId: z.string().optional(),
  modified: z.boolean(),
});

const savedTab = z.object({
  id: z.string(),
  openingIndex: z.number().int().nonnegative().optional(),
  search: z.record(z.string(), z.unknown()).transform(validateStudioSearch),
  info: summary.optional(),
});

export type StoredTab = z.infer<typeof savedTab> & { openingIndex: number };

export function studioSessionKey(ownerId?: string) {
  return `trame:studio:tabs:v1:${ownerId ? `user:${ownerId}` : "guest"}`;
}

export function readStudioSession(key: string) {
  const tabs: StoredTab[] = [];
  const raw = readLocalValue(key);
  if (!raw) return { tabs };
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved?.tabs)) return { tabs };
    const seen = new Set<string>();
    for (const entry of saved.tabs) {
      const tab = savedTab.safeParse(entry).data;
      if (!tab || tab.search.nouveau || tab.id !== projectKey(tab.search) || seen.has(tab.id)) continue;
      seen.add(tab.id);
      tabs.push({ ...tab, openingIndex: tab.openingIndex ?? tabs.length });
    }
    const active = tabs.find((tab) => tab.id === saved.active) ?? tabs[0];
    return { tabs, active, empty: saved.tabs.length === 0 };
  } catch {
    return { tabs };
  }
}

// Les planches restent dans IndexedDB ou sur le compte. Une sauvegarde en cours ne reprend pas au rechargement.
export function serializeStudioSession(tabs: StoredTab[], active?: string) {
  return JSON.stringify({
    active,
    tabs: tabs.map(({ id, openingIndex, search, info }) => ({
      id, openingIndex, search: validateStudioSearch(search), info: info && summary.safeParse(info).data,
    })),
  });
}
