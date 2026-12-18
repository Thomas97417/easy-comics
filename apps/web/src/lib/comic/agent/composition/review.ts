import type { AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { preparePage } from "../../paint";
import { encodeComicFile } from "../../project-file";
import type { compose } from "../compose";
import { checkPage, type RenderReview } from "./render";

type Result = ReturnType<typeof compose>;

export function prepareLettering(plan: AgentPlan, result: Result) {
  if (typeof Path2D === "undefined") return;
  const pages = new Set(plan.commands.flatMap(command => "text" in command ? [result.pageIds.get(command.pageId)] : []));
  if (pages.size) return Promise.all(result.pages.filter(page => pages.has(page.id)).map(page => preparePage(page, true)));
}

// The base draft, source commands and approval indices remain untouched.
// Recalculate for each partial acceptance using only the currently included layers.
export function reviewComposition(plan: AgentPlan, result: Result) {
  const checks = new Map<string, RenderReview>();
  const added = new Set<string>();
  for (const command of plan.commands) {
    if (!("text" in command)) continue;
    const id = result.layerIds.get(command.id);
    if (id) added.add(id);
  }
  if ((!added.size && !result.cutAdjustments.size) || typeof Path2D === "undefined") return { ...result, checks };
  const pages = result.pages.map(page => {
    try {
      const review = checkPage(page, added);
      const cuts = result.cutAdjustments.get(page.id) ?? 0;
      if (cuts) {
        review.report.checked += cuts;
        review.report.adjusted.unshift(cuts === 1 ? "la diagonale (zone contrastée)" : cuts + " diagonales (zones contrastées)");
      }
      if (review.report.checked) checks.set(page.id, review.report);
      return review.page;
    } catch {
      checks.set(page.id, { checked: 0, adjusted: [], warnings: ["Rendu indisponible"] });
      return page;
    }
  });
  const corrected = new Map(pages.map(page => [page.id, page]));
  const comic = { ...result.comic, pages: result.comic.pages.map(p => corrected.get(p.id) ?? p) };
  if (pages.some((p, index) => p !== result.pages[index])) encodeComicFile(comic);
  return { ...result, comic, pages, checks };
}
