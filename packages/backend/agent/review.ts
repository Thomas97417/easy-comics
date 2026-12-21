import type { AgentCommand, AgentPlan } from "./commands";
import { layoutBounds } from "./layout";
import { layerReferences, resultLayers } from "./references";
import { fitPageSettings } from "../page-settings";

type Source = { width: number; height: number; margin?: number; layers: { id: string }[] };
export const frameKey = (id: string) => "frame:" + id;

// Command positions stay relative to the original proposal. Each layout frame is
// independent, and a new page follows its contents unless proposed on its own.
export function reviewPlan(plan: AgentPlan, source?: Source, excluded: string[] = []) {
  const { commands } = plan;
  const pages = new Map<string, Omit<Source, "layers">>();
  const contents = new Set(commands.filter((c) => c.tool !== "createPage").map((c) => c.pageId));
  const created = new Map<string, string>();
  const fills = new Map<string, string>();
  const placements = new Map<string, string>();
  const requirements = new Map<string, string[]>();

  commands.forEach((c, i) => {
    const key = String(i);
    if (c.tool === "createPage") {
      if (!contents.has(c.pageId)) requirements.set(key, []);
    } else if (c.tool === "createLayout") {
      for (const { id } of c.frames) {
        requirements.set(frameKey(id), []);
        created.set(id, frameKey(id));
      }
    } else {
      const depends = layerReferences(c);
      const required = depends.flatMap((id) => created.get(id) ?? []);
      if (c.tool === "removeFromPanel" || c.tool === "moveLayer" || (c.tool === "updateLayer" && c.patch.overflow !== undefined)) {
        required.push(...depends.flatMap((id) => placements.get(id) ?? []));
      }
      if (c.tool === "updateLayer" && (c.patch.fit || c.patch.imagePlacement)) {
        const fill = fills.get(c.id);
        if (fill) required.push(fill);
      }
      requirements.set(key, required);
      if (c.tool === "generateImage") {
        if (!created.has(c.id) && (c.bounds || c.panelId) && !source?.layers.some((layer) => layer.id === c.id))
          created.set(c.id, key);
        else fills.set(c.id, key);
      } else if (c.tool === "cutPanel") {
        for (const id of resultLayers(c)) created.set(id, key);
      } else if (c.tool === "placeInPanel" || c.tool === "removeFromPanel") {
        placements.set(c.id, key);
      } else if (c.tool === "groupLayers" || "text" in c || c.tool === "addEffect") {
        created.set(c.id, key);
      }
    }
  });

  const keys = [...requirements.keys()];
  const rejected = new Set(excluded);
  if (rejected.size !== excluded.length || excluded.some((key) => !requirements.has(key)))
    throw new Error("Les choix ne correspondent plus à cette proposition.");

  function choose(targets: string[], accept: boolean) {
    const next = new Set(rejected);
    function include(key: string) {
      if (!next.delete(key)) return;
      requirements.get(key)?.forEach(include);
    }
    for (const key of targets) {
      if (accept) include(key);
      else next.add(key);
    }
    // A command can only refer to layers introduced earlier in the plan.
    for (const [key, required] of requirements) {
      if (required.some((id) => next.has(id))) next.add(key);
    }
    return [...next];
  }

  const removed = choose([], false);
  const omit = new Set(removed);
  const retained: { command: AgentCommand; index: number }[] = [];
  commands.forEach((c, i) => {
    if (omit.has(String(i))) return;
    const page = pages.get(c.pageId) ?? source;
    if (c.tool === "createPage") pages.set(c.pageId, c);
    if (c.tool === "updatePage" && page) pages.set(c.pageId, fitPageSettings({ ...page, ...c.patch }));
    if (c.tool !== "createLayout") {
      retained.push({ command: c, index: i });
      return;
    }
    const preset = c.layout !== "custom" && page ? layoutBounds(page, c.layout) : undefined;
    const frames = c.frames.flatMap((frame, index) => omit.has(frameKey(frame.id))
      ? [] : [{ ...frame, bounds: preset?.[index] ?? frame.bounds }]);
    if (frames.length === c.frames.length) retained.push({ command: c, index: i });
    else if (frames.length) retained.push({ command: { ...c, layout: "custom", frames }, index: i });
  });
  const retainedPages = new Set(retained.flatMap(({ command: c }) => c.tool === "createPage" ? [] : [c.pageId]));
  const selected = retained.filter(({ command: c }) =>
    c.tool !== "createPage" || !contents.has(c.pageId) || retainedPages.has(c.pageId),
  );
  return {
    plan: { ...plan, commands: selected.map(item => item.command) },
    indexes: selected.map(item => item.index),
    keys, excluded: removed, choose, count: keys.length - removed.length,
  };
}
