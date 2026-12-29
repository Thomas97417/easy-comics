import { normalizeSearchText } from "../search-text";
import type { AgentContext } from "./commands";
import type { Operation } from "./activity";

// The active page may itself be the last completed page of the story.
export const maxNarrativePreviews = 4;
export const maxNarrativeExcerpt = 1800;
export const maxNarrativeText = 18_000;
export const maxNarrativeSummary = 400;

// Page numbers always refer to the editor order, even when some pages are empty.
export function chapterOverview(context: AgentContext, story: readonly { page: number; preview?: string }[]) {
  const activePage = context.pages.findIndex(p => p.id === context.active) + 1;
  const pageCount = context.pages.length;
  const complete = context.memoryScope === "chapter" || activePage === pageCount;
  return {
    chapterNumber: context.chapterNumber, activePage, pageCount,
    lastStoryPage: complete ? story[story.length - 1]?.page : undefined,
    previewPages: story.flatMap(p => p.preview ? [p.page] : []),
  };
}

// Only a completed lookup may set the starting point for subsequent calls.
export function continuationPage(operations?: Operation[]) {
  return operations?.reduce<number | undefined>((page, op) =>
    op.tool === "readChapter" && op.status === "done" ? op.continueFrom ?? page : page, undefined);
}

// Author summaries follow the page. Previews and automatic summaries follow its content.
export function pageMemory<T extends { fingerprint: string; corrected?: boolean }>(prior: T | undefined, fingerprint: string) {
  if (prior?.fingerprint === fingerprint) return prior;
  if (prior?.corrected) return { ...prior, fingerprint, preview: undefined };
}

export function mentionedPages(request: string) {
  const mentions = request.matchAll(/\b(?:pages?|planches?|s[ée]quences?)\s*(?:n[°º]?\s*)?(\d{1,3}\b(?:\s*(?:,|et|&)\s*\d{1,3}\b)*)/gi);
  return new Set(Array.from(mentions).flatMap(match => match[1].match(/\d+/g)!.map(Number)));
}

// Give a recurring subject a chance to bring back its original page even
// when the author doesn't remember the number. Prefer distinctive terms.
const common = new Set("avec dans pour que les des une sur son ses aux qui par est cette fait sans comme meme plus elle lui page pages planche planches case cases scene suite image personnage".split(" "));
export function matchingSummaries<T extends { cached?: { summary?: string } }>(pages: T[], request: string) {
  const words = new Set(normalizeSearchText(request).split(" ").filter(word =>
    word.length >= 3 && !common.has(word) && /\p{L}/u.test(word)));
  if (!words.size) return [];
  const counts = new Map<string, number>();
  const candidates = pages.map(page => {
    const matches = [...new Set(normalizeSearchText(page.cached?.summary ?? "").split(" "))].filter(word => words.has(word));
    for (const word of matches) counts.set(word, (counts.get(word) ?? 0) + 1);
    return { page, matches };
  });
  return candidates.filter(item => item.matches.length).map(({ page, matches }) => ({
    page, score: matches.reduce((total, word) => total + 1 / counts.get(word)!, 0),
  })).sort((a, b) => b.score - a.score).map(item => item.page);
}

export function narrativeTargets(pages: readonly {
  page: number; summary?: string; preview?: string; illustrated: boolean;
}[] = []) {
  const missing = pages.filter((p) => !p.summary);
  return [
    ...missing.filter((p) => p.preview),
    ...missing.filter((p) => !p.illustrated && !p.preview).reverse(),
  ].slice(0, maxNarrativePreviews).map((p) => p.page);
}
