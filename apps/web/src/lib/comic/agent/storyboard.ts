import { isImageCommand, type AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { newFrameIds } from "@my-better-t-app/backend/agent/cuts";
import { storyboardLayers, type StoryboardSource } from "@my-better-t-app/backend/agent/storyboard";
import { fitPageSettings } from "@my-better-t-app/backend/page-settings";
import { layerLocations, panelFrame } from "../layer-stack";
import { layoutBounds, layouts, type ComicPage, type Geometry } from "../model";

type Bounds = Omit<Geometry, "rotation">;
type Group = Extract<AgentCommand, { tool: "groupLayers" }>;
export type StoryboardStep = {
  command: AgentCommand;
  index: number;
  illustration?: number;
  target?: string;
  before?: string;
};
export type StoryboardSection = {
  frameId?: string;
  number?: number;
  bounds?: Bounds;
  group?: Group;
  groupIndex?: number;
  existingFrame?: boolean;
  members?: string[];
  steps: StoryboardStep[];
};
export type StoryboardPage = {
  id: string;
  name: string;
  nameIndex?: number;
  creation?: Extract<AgentCommand, { tool: "createPage" }>;
  size?: Pick<ComicPage, "width" | "height">;
  layouts: string[];
  sections: StoryboardSection[];
};

export function casePosition(bounds: Bounds, size: NonNullable<StoryboardPage["size"]>) {
  return {
    left: `${100 * bounds.x / size.width}%`, top: `${100 * bounds.y / size.height}%`,
    width: `${100 * bounds.width / size.width}%`, height: `${100 * bounds.height / size.height}%`,
  };
}

// A continuous panorama has one illustration section but several final frames.
export function storyboardCaseCount(page: StoryboardPage) {
  return page.sections.reduce((sum, section) =>
    sum + Number(!!section.number) + section.steps.reduce((n, { command }) =>
      n + (command.tool === "cutPanel" ? newFrameIds(command).length : 0), 0), 0);
}

function containingCase(sections: StoryboardSection[], box: Bounds) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const matches = sections.filter(({ bounds: b }) =>
    b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function pageLayers(existing?: ComicPage, source?: StoryboardSource) {
  const live = layerLocations(existing?.layers ?? []).map(({ entry, ancestors }) => ({
    id: entry.id, kind: entry.kind, name: entry.name, parent: ancestors.at(-1)?.id,
    frameId: entry.kind === "group" ? panelFrame(entry)?.id : undefined,
    text: "text" in entry ? entry.text : undefined,
    bounds: entry.kind === "group" ? undefined : {
      x: entry.x, y: entry.y, width: entry.width, height: entry.height,
    },
  }));
  const layers = new Map(storyboardLayers(live).map((layer) => [layer.id, layer]));
  for (const layer of source?.layers ?? []) {
    layers.set(layer.id, { ...layer, bounds: layer.bounds ?? layers.get(layer.id)?.bounds });
  }
  return layers;
}

function caseNumber(name?: string) {
  const match = name?.trim().match(/^case\s+([1-9]\d*)$/i);
  if (match && Number.isSafeInteger(Number(match[1]))) return Number(match[1]);
}

// A single retouch of Case 3 stays Case 3, even if it is the first (or only) output.
function numberCases(sections: StoryboardSection[]) {
  const used = new Set<number>();
  for (const section of sections) {
    if (section.number && !used.has(section.number)) used.add(section.number);
    else section.number = undefined;
  }
  let next = 1;
  for (const section of sections) {
    if (section.number) continue;
    while (used.has(next)) next++;
    section.number = next++;
  }
  sections.sort((a, b) => a.number! - b.number!);
}

function organizePage(id: string, steps: StoryboardStep[], existing?: ComicPage, source?: StoryboardSource): StoryboardPage {
  const creation = steps.find(({ command }) => command.tool === "createPage");
  const created = creation?.command.tool === "createPage" ? creation.command : undefined;
  let page = created ?? source ?? existing;
  const layers = pageLayers(existing, source);
  const text = new Map([...layers].map(([id, layer]) => [id, layer.text]));
  const sections: StoryboardSection[] = [];
  const byId = new Map<string, StoryboardSection>();
  const layoutNames: string[] = [];
  const boxes = new Map<string, Bounds>();
  const other: StoryboardSection = { steps: [] };
  const owners = new Map<string, string>();
  for (const layer of layers.values()) if (layer.frameId) owners.set(layer.id, layer.frameId);
  for (const { command } of steps) {
    if ("panelId" in command && command.panelId) owners.set(command.id, command.panelId);
    if (command.tool === "cutPanel") {
      const source = owners.get(command.id) ?? command.id;
      for (const id of newFrameIds(command)) owners.set(id, source);
      if (command.groupId) owners.set(command.groupId, source);
    }
  }
  function owner(id: string) {
    const parent = owners.get(id);
    return parent && (owners.get(parent) ?? parent);
  }

  function addCase(key: string, bounds?: Bounds, number?: number) {
    const section: StoryboardSection = { frameId: key, number, bounds, steps: [] };
    sections.push(section);
    byId.set(key, section);
  }

  // Layout frames establish reading order, independent of the order of image generation.
  for (const { command: c } of steps) {
    if (c.tool === "updatePage" && page) {
      page = fitPageSettings({ ...page, ...c.patch });
    } else if (c.tool === "createLayout") {
      const preset = page && c.layout !== "custom" ? layoutBounds(page, c.layout) : undefined;
      layoutNames.push(layouts.find((layout) => layout.id === c.layout)?.name ?? "Mise en page personnalisée");
      c.frames.forEach((frame, i) => addCase(frame.id, preset?.[i] ?? frame.bounds));
    } else if (isImageCommand(c) && !byId.has(c.id) && (!owner(c.id) || owner(c.id) === c.id)) {
      const layer = layers.get(c.id);
      const bounds = boxes.get(c.id) ?? layer?.bounds ?? (c.tool === "generateImage" ? c.bounds : undefined);
      addCase(c.id, bounds, caseNumber(layer?.name) ?? caseNumber(layer?.groupName));
    } else if ("bounds" in c && c.bounds) {
      boxes.set(c.id, c.bounds);
    } else if (c.tool === "updateLayer") {
      const section = byId.get(c.id);
      const box = section?.bounds ?? boxes.get(c.id) ?? layers.get(c.id)?.bounds;
      if (box) {
        const updated = { ...box, ...c.patch };
        if (section) section.bounds = updated;
        else boxes.set(c.id, updated);
      }
    }
  }

  // For a dialogue-only proposal the frame itself does not appear in the plan.
  // Use group membership first, and only infer a frame when the position is unambiguous.
  const frames: StoryboardSection[] = [...sections];
  for (const layer of layers.values()) {
    if (byId.has(layer.id) || (layer.kind !== "image" && layer.kind !== "panel") ||
      (layer.frameId && layer.frameId !== layer.id)) continue;
    frames.push({
      frameId: layer.id, bounds: boxes.get(layer.id) ?? layer.bounds, existingFrame: true,
      number: caseNumber(layer.name) ?? caseNumber(layer.groupName), steps: [],
    });
  }
  for (const { command: c } of steps) {
    if (!("id" in c) || c.tool === "groupLayers") continue;
    const layer = layers.get(c.id);
    const box = boxes.get(c.id);
    const frameId = owner(c.id) ?? (layer?.kind === "image" || layer?.kind === "panel" ? c.id : undefined);
    const frame = frameId ? frames.find((f) => f.frameId === frameId) : box && containingCase(frames, box);
    if (frame?.existingFrame && frame.frameId && !byId.has(frame.frameId)) {
      sections.push(frame);
      byId.set(frame.frameId, frame);
    }
  }
  numberCases(sections);

  // An explicit group wins over geometry, even when a caption sits outside its frame.
  for (const { command: c, index } of steps) {
    if (c.tool !== "groupLayers") continue;
    const cases = c.ids.map((key) => byId.get(key)).filter((section) => section?.number);
    let section = cases.length === 1 ? cases[0] : undefined;
    if (!section || section.group) {
      section = { steps: [] };
      sections.push(section);
    }
    section.group = c;
    section.groupIndex = index;
    section.members = c.ids.flatMap((key) => {
      const member = byId.get(key);
      if (member === section) return [];
      const label = member?.number ? `Case ${member.number}` : member?.group?.name ?? layers.get(key)?.name;
      return label ? [label] : [];
    });
    byId.set(c.id, section);
    for (const key of c.ids) if (!byId.has(key)) byId.set(key, section);
  }

  for (const step of steps) {
    const c = step.command;
    if (c.tool === "createPage" || c.tool === "createLayout" || c.tool === "groupLayers") continue;
    if (c.tool === "updatePage") {
      other.steps.push(step);
      continue;
    }
    const box = boxes.get(c.id);
    const layer = layers.get(c.id);
    const frameId = owner(c.id);
    const parent = frameId ? byId.get(frameId) : box && containingCase(frames, box);
    const section = byId.get(c.id) ?? parent ?? other;
    const before = c.tool === "updateLayer" && c.patch.text ? text.get(c.id) : undefined;
    section.steps.push({ ...step, target: layer?.name, before });
    if ("text" in c) text.set(c.id, c.text);
    if (c.tool === "updateLayer" && c.patch.text) text.set(c.id, c.patch.text);
  }
  if (other.steps.length) sections.push(other);
  return {
    id, name: page?.name || "Planche existante", nameIndex: creation?.index, creation: created,
    size: page && { width: page.width, height: page.height }, layouts: layoutNames,
    sections: sections.filter((section) => !section.existingFrame || section.group || section.steps.length),
  };
}

export function organizeStoryboard(commands: AgentCommand[], pages: ComicPage[], source?: StoryboardSource) {
  // Edits use original command indices. Files use the global order of image commands only.
  const steps = new Map<string, StoryboardStep[]>();
  let illustrations = 0;
  commands.forEach((command, index) => {
    const page = steps.get(command.pageId) ?? [];
    page.push({ command, index, illustration: isImageCommand(command) ? ++illustrations : undefined });
    steps.set(command.pageId, page);
  });
  return [...steps].map(([id, items]) =>
    organizePage(id, items, pages.find((page) => page.id === id), source?.id === id ? source : undefined),
  );
}
