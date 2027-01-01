import { z } from "zod";
import { readLocalValue } from "@/lib/local-storage";

export const viewOrder = ["chat", "canvas", "script", "preview"] as const;
export type StudioView = typeof viewOrder[number];
type Pair = { main: StudioView; left: StudioView };
export type ViewLayout = { main: StudioView; left?: StudioView; restore?: Pair };
export type ViewHistory = { tabs: StudioView[]; entries: ViewLayout[]; index: number };

const view = z.enum(viewOrder);
const session = z.object({
  tabs: z.array(view).min(1).max(viewOrder.length),
  main: view,
  left: view.optional(),
}).refine(({ tabs, main, left }) =>
  new Set(tabs).size === tabs.length && tabs.includes(main) && (!left || (left !== main && tabs.includes(left))));

function readViews(key: string) {
  const raw = readLocalValue(key);
  if (!raw) return;
  try {
    return session.safeParse(JSON.parse(raw)).data;
  } catch {
    return;
  }
}

// L’ordre suit les ouvertures, y compris depuis l’historique, un lien ou la vue partagée.
function withLayout(tabs: StudioView[], { main, left }: ViewLayout) {
  const opened = left && !tabs.includes(left) ? [...tabs, left] : tabs;
  return opened.includes(main) ? opened : [...opened, main];
}

export function initialViews(key: string, initial: StudioView, focusChat: boolean): ViewHistory {
  const saved = readViews(key);
  const layout: ViewLayout = focusChat ? { main: "chat" } : { main: saved?.main ?? initial, left: saved?.left };
  return { tabs: withLayout(saved?.tabs ?? [], layout), entries: [layout], index: 0 };
}

export function visit(history: ViewHistory, next: ViewLayout): ViewHistory {
  const { entries, index, tabs } = history;
  const current = entries[index];
  if (current.main === next.main && current.left === next.left && current.restore === next.restore) return history;
  const recent = entries.slice(Math.max(0, index - 48), index + 1);
  return { tabs: withLayout(tabs, next), entries: [...recent, next], index: recent.length };
}

export function moveView(history: ViewHistory, step: -1 | 1): ViewHistory {
  const index = history.index + step;
  const next = history.entries[index];
  return next ? { ...history, index, tabs: withLayout(history.tabs, next) } : history;
}

export function dismissView(history: ViewHistory, view: StudioView): ViewHistory {
  const { tabs, entries, index } = history;
  if (tabs.length === 1 || !tabs.includes(view)) return history;
  const { main, left } = entries[index];
  const remaining = tabs.filter(id => id !== view);
  if (view === left) return visit({ ...history, tabs: remaining }, { main });
  if (view !== main) return { ...history, tabs: remaining };

  const available = tabs.filter(id => id !== left);
  const position = available.indexOf(view);
  const neighbor = available[position + 1] ?? available[position - 1];
  return visit({ ...history, tabs: remaining }, neighbor ? { main: neighbor, left } : { main: remaining[0] });
}
