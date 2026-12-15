import { isImageCommand, type AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { layerLocations } from "../layer-stack";
import { layoutBounds, layouts, type ComicPage, type Geometry } from "../model";

type Bounds = Omit<Geometry, "rotation">;
type Group = Extract<AgentCommand, { tool: "groupLayers" }>;
export type StoryboardStep = {
  command: AgentCommand;
  index: number;
  illustration?: number;
  target?: string;
};
export type StoryboardSection = {
  frameId?: string;
  number?: number;
  bounds?: Bounds;
  group?: Group;
  members?: string[];
  steps: StoryboardStep[];
};
export type StoryboardPage = {
  id: string;
  name: string;
  nameIndex?: number;
  size?: Pick<ComicPage, "width" | "height">;
  layouts: string[];
  sections: StoryboardSection[];
};

function containingCase(sections: StoryboardSection[], box: Bounds) {
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  const matches = sections.filter(({ bounds: b }) =>
    b && x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height,
  );
  return matches.length === 1 ? matches[0] : undefined;
}

function organizePage(id: string, steps: StoryboardStep[], existing?: ComicPage): StoryboardPage {
  const creation = steps.find(({ command }) => command.tool === "createPage");
  const page = creation?.command.tool === "createPage" ? creation.command : existing;
  const layers = new Map(layerLocations(existing?.layers ?? []).map(({ entry }) => [entry.id, entry]));
  const sections: StoryboardSection[] = [];
  const byId = new Map<string, StoryboardSection>();
  const layoutNames: string[] = [];
  const boxes = new Map<string, Bounds>();
  const other: StoryboardSection = { steps: [] };

  function addCase(key: string, bounds?: Bounds) {
    const section: StoryboardSection = { frameId: key, number: sections.length + 1, bounds, steps: [] };
    sections.push(section);
    byId.set(key, section);
  }

  // Layout frames establish reading order, independent of the order of image generation.
  for (const { command: c } of steps) {
    if (c.tool === "createLayout") {
      const preset = page && c.layout !== "custom" ? layoutBounds(page, c.layout) : undefined;
      layoutNames.push(layouts.find((layout) => layout.id === c.layout)?.name ?? "Mise en page personnalisée");
      c.frames.forEach((frame, i) => addCase(frame.id, preset?.[i] ?? frame.bounds));
    } else if (c.tool === "generateImage" && !byId.has(c.id)) {
      const layer = layers.get(c.id);
      addCase(c.id, boxes.get(c.id) ?? (layer?.kind === "panel" ? layer : c.bounds));
    } else if (c.tool === "addBubble" || c.tool === "addText") {
      boxes.set(c.id, c.bounds);
    } else if (c.tool === "updateLayer") {
      const section = byId.get(c.id);
      const layer = layers.get(c.id);
      const box = section?.bounds ?? boxes.get(c.id) ?? (layer?.kind !== "group" ? layer : undefined);
      if (box) {
        const updated = { ...box, ...c.patch };
        if (section) section.bounds = updated;
        else boxes.set(c.id, updated);
      }
    }
  }

  // An explicit group wins over geometry, even when a caption sits outside its frame.
  for (const { command: c } of steps) {
    if (c.tool !== "groupLayers") continue;
    const cases = c.ids.map((key) => byId.get(key)).filter((section) => section?.number);
    let section = cases.length === 1 ? cases[0] : undefined;
    if (!section || section.group) {
      section = { steps: [] };
      sections.push(section);
    }
    section.group = c;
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
    const box = boxes.get(c.id);
    const section = byId.get(c.id) ?? (box && containingCase(sections, box)) ?? other;
    section.steps.push({ ...step, target: layers.get(c.id)?.name });
  }
  if (other.steps.length) sections.push(other);
  return {
    id, name: page?.name || "Planche existante", nameIndex: creation?.index,
    size: page && { width: page.width, height: page.height }, layouts: layoutNames, sections,
  };
}

export function organizeStoryboard(commands: AgentCommand[], pages: ComicPage[]) {
  // Edits use original command indices. Files use the global order of image commands only.
  const steps = new Map<string, StoryboardStep[]>();
  let illustrations = 0;
  commands.forEach((command, index) => {
    const page = steps.get(command.pageId) ?? [];
    page.push({ command, index, illustration: isImageCommand(command) ? ++illustrations : undefined });
    steps.set(command.pageId, page);
  });
  return [...steps].map(([id, items]) => organizePage(id, items, pages.find((page) => page.id === id)));
}
