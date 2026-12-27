import { ConvexError } from "convex/values";
import { annotationSources, isImageSource } from "../../agent/annotations";
import { contextSchema, planSchema, type AgentContext, type AgentPlan } from "../../agent/commands";
import { layerReferences, resultLayers } from "../../agent/references";
import { reviewPlan } from "../../agent/review";
import { revisePlan, validatePlan, type Drawing } from "../../agent/validate";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { annotatedTurn, historyFor, isUuid, owned } from "./access";

type Turn = Doc<"agentTurns">;

// The editor allocates UUIDs locally. Only accept navigation links for aliases
// actually created in the retained plan, never remap an existing project ID.
function checkLinks(plan: AgentPlan, context: AgentContext, links: NonNullable<Turn["links"]>) {
  const pages = new Set(plan.commands.flatMap(c => c.tool === "createPage" ? [c.pageId] : []));
  const layers = new Set(plan.commands.flatMap(resultLayers));
  const used = new Set([...context.pages, ...context.layers].map(item => item.id));
  for (const layer of context.layers) layers.delete(layer.id);
  for (const [entries, allowed] of [[links.pages, pages], [links.layers, layers]] as const) {
    for (const { alias, id } of entries) {
      if (!allowed.delete(alias) || !isUuid(id) || used.has(id)) throw new ConvexError("Lien de canevas invalide.");
      used.add(id);
    }
  }
}

export function messageImages(turn: Turn, context?: AgentContext) {
  const sources = turn.messageSources ?? turn.sources;
  const original = context ?? (sources.length ? contextSchema.safeParse(JSON.parse(turn.context)).data : undefined);
  const seen = new Set(turn.attachments);
  const images: { file: Id<"agentFiles">; name: string }[] = [];
  function add(file: Id<"agentFiles">, name?: string) {
    if (seen.has(file)) return;
    seen.add(file);
    images.push({ file, name: name?.trim() || "Image" });
  }

  for (const { layerId, file } of sources) {
    // Older turns may only retain retouch inputs. Only show those tied to the original request.
    if (!turn.messageSources && original && !isImageSource(original, turn.annotations ?? [], layerId)) continue;
    add(file, original?.layers.find((layer) => layer.id === layerId)?.name);
  }
  for (const { file, index } of turn.annotationImages ?? []) {
    add(file, turn.annotations?.[index]?.label);
  }
  return images;
}

export function summarizeProposal(turn: Turn) {
  if (turn.status !== "ready" || !turn.plan) return;
  try {
    const { commands } = planSchema.parse(JSON.parse(turn.plan));
    if (!commands.length) return;
    const pageIds = new Set(commands.map(({ pageId }) => pageId));
    const newPages = commands.flatMap((command) => {
      if (command.tool !== "createPage") return [];
      const { pageId: id, name, width, height } = command;
      pageIds.delete(id);
      return [{ id, name, width, height }];
    });
    const { active, layers } = contextSchema.parse(JSON.parse(turn.context));
    const originalIds = new Set(layers.map(({ id }) => id));
    const modifiedIds = new Set(commands.flatMap((command) => {
      if (command.pageId !== active) return [];
      return layerReferences(command);
    }).filter((id) => originalIds.has(id)));
    return {
      id: turn._id,
      pageIds: [...pageIds],
      newPages,
      modifiedLayers: modifiedIds.size ? { pageId: active, ids: [...modifiedIds] } : undefined,
      createdAt: turn._creationTime,
    };
  } catch {
    // An unreadable historical plan should not prevent listing the other conversations.
    return undefined;
  }
}

export function reviewedPlan(
  turn: Turn, excluded: string[], changes: { index: number; value: string }[] = [], links?: Turn["links"],
) {
  if (!turn.plan) throw new ConvexError("Proposition introuvable.");
  const context = contextSchema.parse(JSON.parse(turn.context));
  const original = context.pages.find((page) => page.id === context.active);
  const plan = revisePlan(planSchema.parse(JSON.parse(turn.plan)), changes);
  const review = reviewPlan(plan, original && { ...original, layers: context.layers }, excluded);
  if (!review.count) throw new ConvexError("Aucun changement retenu.");
  if (links) checkLinks(review.plan, context, links);
  return { ...validatePlan(review.plan, context), excluded: review.excluded, indexes: review.indexes };
}

export async function planningHistory(ctx: QueryCtx, turn: Turn) {
  const recent = await historyFor(ctx, turn).take(7);
  const previous = recent.slice(1);
  const sources = annotationSources(turn.annotations);
  // A referenced plan can predate the six most recent exchanges. Keep its original command indices.
  for (const sourceId of sources) {
    if (previous.some((item) => item._id === sourceId)) continue;
    const source = await annotatedTurn(ctx, turn, sourceId);
    if (source) previous.push(source);
  }
  return previous.sort((a, b) => a._creationTime - b._creationTime).map((item, index, list) => {
    const annotated = sources.has(item._id);
    const plan = item.excluded?.length && !annotated
      ? JSON.stringify(reviewedPlan(item, item.excluded).plan)
      : item.plan;
    return {
      request: item.text,
      annotations: item.annotations,
      sourceTurnId: annotated ? item._id : undefined,
      revisionTarget: item._id === turn.revisionOf || undefined,
      response: index === list.length - 1 || annotated ? plan : plan?.slice(0, 8000),
      excluded: annotated ? item.excluded : undefined,
      result: item.status,
      story: item.plan && item.storyProposals?.map(({ scope, outcome }) => ({ scope, result: outcome ?? "pending" })),
    };
  });
}

// Only approved retouches need a source. The chat may already have supplied it.
export async function retouchSources(ctx: MutationCtx, turn: Turn, drawings: Drawing[], uploads: Turn["sources"]) {
  const edits = drawings.filter((drawing) => drawing.edit);
  const sources = new Map(turn.sources.map((source) => [source.layerId, source]));
  for (const source of uploads) {
    if (sources.has(source.layerId) || !edits.some((drawing) => drawing.id === source.layerId))
      throw new ConvexError("Source de retouche inattendue.");
    sources.set(source.layerId, source);
  }
  const result = edits.map(({ id }) => {
    const source = sources.get(id);
    if (!source) throw new ConvexError("L’image à retoucher est introuvable.");
    return source;
  });
  await Promise.all(result.map(({ file }) => owned(ctx, turn, file)));
  return result;
}
