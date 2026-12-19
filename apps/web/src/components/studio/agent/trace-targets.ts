import { isImageCommand, toolLabels, type AgentPlan } from "@my-better-t-app/backend/agent/commands";
import { resultLayers } from "@my-better-t-app/backend/agent/references";
import { reviewPlan } from "@my-better-t-app/backend/agent/review";
import { layerLocations } from "@/lib/comic/layer-stack";
import type { ComicPage } from "@/lib/comic/model";
import type { CanvasTarget } from "./trace-canvas";
import type { Turn } from "./types";
import type { Proposal } from "./use-proposal";

type Change = { label: string; caption: string; target: CanvasTarget };
type Preview = Pick<Proposal, "pages" | "plan" | "pageIds" | "layerIds" | "excluded">;

// Reuse the layer index across turns referring to the same immutable page.
const indices = new WeakMap<ComicPage, Map<string, string>>();
function index(page: ComicPage) {
  let names = indices.get(page);
  if (!names) {
    names = new Map(layerLocations(page.layers).map(({ entry }) => [entry.id, entry.name]));
    indices.set(page, names);
  }
  return names;
}

export function traceTargets(turn: Turn, pages: ComicPage[], plan?: AgentPlan, preview?: Preview) {
  const images = new Map<number, CanvasTarget>();
  const changes: Change[] = [];
  const results = new Map<number, CanvasTarget>();
  function correction(indexes: number[]) {
    const targets = indexes.flatMap(i => results.get(i) ?? []);
    const first = targets[0];
    if (!first || targets.some(t => t.pageId !== first.pageId)) return;
    return { ...first, layerIds: [...new Set(targets.flatMap(t => t.layerIds))] };
  }
  function locate({ pageId, layerIds }: CanvasTarget): CanvasTarget | undefined {
    const projected = preview?.pages.find(p => p.id === pageId);
    const page = projected ?? pages.find(p => p.id === pageId);
    if (!page) return;
    const ids = layerIds.filter(id => index(page).has(id));
    if (layerIds.length && !ids.length) return;
    return { pageId, layerIds: ids, reviewId: projected ? turn._id : undefined };
  }
  if (!plan || (!preview && turn.status !== "applied")) return { locate, images, changes, correction };
  const links = turn.trace?.links;
  const pageIds = preview?.pageIds ?? new Map(links?.pages.map(({ alias, id }) => [alias, id]));
  const layerIds = preview?.layerIds ?? new Map(links?.layers.map(({ alias, id }) => [alias, id]));
  const excluded = preview?.excluded ?? turn.excluded;
  const review = excluded?.length ? reviewPlan(plan, turn.storyboardSource, excluded) : undefined;
  const selected = preview?.plan ?? review?.plan ?? plan;
  // Approval indices are relative to the full plan, even when just one illustration survives.
  const numbers = new Map(plan.commands.filter(isImageCommand).map((cmd, i) => [cmd.id, i + 1]));
  const created = new Set(plan.commands.flatMap(c => c.tool === "createPage" ? [c.pageId] : []));
  const original = new Set(turn.storyboardSource?.layers.map(layer => layer.id));
  const tracked = new Set(turn.operations?.flatMap(op => op.tool === "illustration" ? [op.image] : []));
  for (const [i, command] of selected.commands.entries()) {
    const pageId = pageIds.get(command.pageId) ?? (!created.has(command.pageId) && command.pageId);
    if (!pageId) continue;
    const page = (preview?.pages ?? pages).find(p => p.id === pageId);
    if (!page) continue;
    const ids = resultLayers(command);
    // Older turns may lack the mapping. Never mistake an alias for a live ID.
    const layerIdsForCommand = ids.flatMap(id => layerIds.get(id) ?? (preview || original.has(id) ? [id] : []));
    if (ids.length && !layerIdsForCommand.length) continue;
    const target = locate({ pageId, layerIds: layerIdsForCommand });
    if (!target) continue;
    results.set(review?.indexes[i] ?? i, target);
    if (isImageCommand(command)) {
      const number = numbers.get(command.id);
      if (number) {
        images.set(number, target);
        if (!tracked.has(number)) changes.push({ label: "Illustration " + number, caption: page.name, target });
      }
      continue;
    }
    const label = command.tool === "updateLayer" && (command.patch.x !== undefined || command.patch.y !== undefined)
      ? "Déplacement" : toolLabels[command.tool];
    const name = target.layerIds.length === 1 ? index(page).get(target.layerIds[0]) :
      target.layerIds.length ? target.layerIds.length + " calques" : undefined;
    changes.push({ label, caption: [page.name, name].filter(Boolean).join(" · "), target });
  }
  return { locate, images, changes, correction };
}
