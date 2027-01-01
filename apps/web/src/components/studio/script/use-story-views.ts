import { useState } from "react";
import type { NarrativeEntry } from "@/lib/comic/agent/narrative";
import type { Scope } from "@/lib/comic/story/plan";
import type { Card } from "../agent/types";

type WritingView = Scope | "pages";
export type StoryView = WritingView | "references";
type Selection = { ids: ReadonlySet<string>; panel?: boolean };
const empty: Selection = { ids: new Set() };

export function useStoryViews(opened: boolean, openScript: () => void) {
  const [writingView, setWritingView] = useState<WritingView>("chapter");
  const [references, setReferences] = useState<{ section?: Card["kind"] }>();
  const [seriesSection, setSeriesSection] = useState<Card["kind"] | "closed">();
  const [pinned, pinLibrary] = useState(false);
  const [summaries, setSummaries] = useState<{ entry?: NarrativeEntry }>();
  const [selections, setSelections] = useState<Partial<Record<WritingView, Selection>>>({});
  const view: StoryView = references ? "references" : writingView;
  const { ids: focusIds, panel } = selections[writingView] ?? empty;
  const focus = focusIds.size === 1 ? focusIds.values().next().value : undefined;

  function select(key: WritingView, ids: ReadonlySet<string>, panel?: boolean) {
    if (key === "series") pinLibrary(false);
    setSelections(previous => ({ ...previous, [key]: { ids, panel } }));
  }
  function show(next: StoryView, id?: string) {
    setSummaries(undefined);
    setReferences(next === "references" ? {} : undefined);
    if (next === "references") return;
    setWritingView(next);
    // Un lien explicite prime sur la sélection retrouvée en changeant d’onglet.
    if (id) select(next, new Set([id]));
  }
  function openSection(kind: Card["kind"] | "closed") {
    if (view !== "series") {
      show("series");
      select("series", selections.series?.ids ?? empty.ids, false);
    }
    pinLibrary(kind !== "closed");
    setSeriesSection(kind);
  }
  function openSummaries(entry?: NarrativeEntry) {
    if (view !== "pages") show("pages", entry?.page.id);
    setSummaries({ entry });
  }
  function openPage(pageId: string) {
    show("pages", pageId);
    if (!opened) openScript();
  }
  function openReferences(section?: Card["kind"]) {
    setSummaries(undefined);
    setReferences({ section });
    if (!opened) openScript();
  }
  function finish() {
    setReferences(undefined);
    setSummaries(undefined);
    setSelections({});
  }
  // Libérer la place pour les détails. Un clic sur un repère le rouvre à côté de la carte.
  const compact = writingView === "series" && !!focusIds.size && panel !== false && !pinned;
  return {
    view, show, finish, focus, focusIds, panel,
    setFocusIds: (ids: ReadonlySet<string>, panel?: boolean) => select(writingView, ids, panel),
    openScenario: () => { show("chapter"); select("chapter", empty.ids, true); },
    openReferences, referenceTarget: references?.section, openSection, seriesSection: compact ? "closed" as const : seriesSection,
    openPage, openSummaries, summaries, closeSummaries: () => setSummaries(undefined),
  };
}
