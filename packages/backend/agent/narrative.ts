// The active page may itself be the last completed page of the story.
export const maxNarrativePreviews = 4;
export const maxNarrativeExcerpt = 1800;
export const maxNarrativeText = 18_000;
export const maxNarrativeSummary = 400;

// Author summaries follow the page. Previews and automatic summaries follow its content.
export function pageMemory<T extends { fingerprint: string; corrected?: boolean }>(prior: T | undefined, fingerprint: string) {
  if (prior?.fingerprint === fingerprint) return prior;
  if (prior?.corrected) return { ...prior, fingerprint, preview: undefined };
}

export function mentionedPages(request: string) {
  const mentions = request.matchAll(/\b(?:page|planche)\s*(?:n[°º]\s*)?(\d{1,3})\b/gi);
  return new Set(Array.from(mentions, (match) => Number(match[1])));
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
