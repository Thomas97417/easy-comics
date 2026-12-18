import type { AgentContext } from "./commands";

type SourceLayer = Pick<AgentContext["layers"][number], "id" | "kind" | "name" | "parent" | "bounds" | "text" | "frameId">;

export type StoryboardSource = AgentContext["pages"][number] & {
  layers: ReturnType<typeof storyboardLayers>;
};

// A group can contain several complete cases. Only a group with one frame identifies
// its lettering unambiguously, including lettering placed outside the frame.
export function storyboardLayers(layers: SourceLayer[], selected?: ReadonlySet<string>) {
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  const frames = new Map<string, string | null>();

  function ancestors(layer: SourceLayer) {
    const ids = new Set<string>();
    let parent = layer.parent;
    while (parent && !ids.has(parent)) {
      ids.add(parent);
      parent = byId.get(parent)?.parent;
    }
    return ids;
  }

  for (const layer of layers) {
    if (layer.kind !== "image" && layer.kind !== "panel") continue;
    for (const group of ancestors(layer)) frames.set(group, frames.has(group) ? null : layer.id);
  }
  // An explicit mask wins even when several illustrations share it.
  for (const layer of layers) {
    if (layer.kind === "group" && layer.frameId) frames.set(layer.id, layer.frameId);
  }

  return layers.filter(({ id }) => !selected || selected.has(id)).map((layer) => {
    const group = [...ancestors(layer)].find((id) => frames.get(id));
    const { id, name, kind, bounds } = layer;
    return {
      id, name, kind, bounds, text: layer.text,
      frameId: group ? frames.get(group) ?? undefined : undefined,
      groupName: group ? byId.get(group)?.name : undefined,
    };
  });
}
