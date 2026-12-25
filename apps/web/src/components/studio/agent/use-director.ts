import { useEffect, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { requestWithAnnotations } from "@my-better-t-app/backend/agent/annotations";
import { canDirect } from "@my-better-t-app/backend/agent/direction";
import { canSelectAfter } from "@my-better-t-app/backend/agent/retouch";
import { planSchema } from "@my-better-t-app/backend/agent/commands";
import { reviewPlan } from "@my-better-t-app/backend/agent/review";
import { compose } from "@/lib/comic/agent/compose";
import { reviewComposition } from "@/lib/comic/agent/composition/review";
import { pageReference, uploadJpeg } from "@/lib/comic/agent/files";
import { flattenLayers } from "@/lib/comic/layer-stack";
import { sha256 } from "@/lib/sha256";
import { comicActionMessage } from "@/lib/comic/cloud";
import type { Turn } from "./types";
import type { Proposal } from "./use-proposal";
import { flexibleCut } from "@/lib/comic/agent/composition/panorama";
import { useCorrectedImages } from "./use-corrected-images";

export function compositionScope(turn: Turn) {
  const request = requestWithAnnotations(turn.text, turn.annotations);
  return { ...turn.scope, refineCuts: flexibleCut(request) };
}

function geometry(proposal: Proposal) {
  const aliases = new Map([...proposal.layerIds].map(([key, id]) => [id, key]));
  const pageAliases = new Map([...proposal.pageIds].map(([key, id]) => [id, key]));
  const illustrated = new Set(proposal.plan.commands.flatMap(c =>
    c.tool === "generateImage" || c.tool === "editImage" ? [c.id] : []));
  return proposal.pages.map(({ id: page, width, height, layers }) => ({
    pageId: pageAliases.get(page), width, height,
    adjustments: proposal.checks.get(page)?.adjusted,
    warnings: proposal.checks.get(page)?.warnings,
    layers: flattenLayers(layers).flatMap(layer => {
      const id = aliases.get(layer.id) ?? (illustrated.has(layer.id) ? layer.id : undefined);
      if (!id || id.startsWith(":") || layer.hidden) return [];
      const { x, y, width, height, rotation, kind } = layer;
      return [{ id, kind, x, y, width, height, rotation, opacity: layer.opacity,
        ...("polygon" in layer && { polygon: layer.polygon }),
        ...("text" in layer && { fontSize: layer.fontSize, font: layer.font, color: layer.color }),
        ...(layer.kind === "text" && layer.sound && { sound: layer.sound, textStroke: layer.textStroke }),
        ...(layer.kind === "effect" && { effect: layer.effect }),
      }];
    }),
  }));
}

export function wantsDirection(turn: Turn, plan: Proposal["plan"]) {
  return !!turn.settings.director && canDirect(plan);
}

async function render(proposal: Proposal) {
  const images = await Promise.all(proposal.pages.map(pageReference));
  const signature = await sha256((await Promise.all(images.map(sha256))).join("/"));
  return { images, signature };
}

export function useDirector(before?: Proposal, active?: Turn) {
  const begin = useMutation(api.agent.director.begin);
  const [problem, setProblem] = useState<{ id: string; error: string }>();
  const [choice, setChoice] = useState<{ id: string; after: boolean }>();
  const direction = active?.direction;
  const stage = direction?.stage;
  const id = before?.turn._id;
  const eligible = !!before && wantsDirection(before.turn, before.plan);
  const planJson = direction?.plan;
  const corrected = useCorrectedImages(before, active);
  const images = corrected.images;
  const projected = useMemo(() => {
    if (!before || !planJson || !images || stage === "review") return;
    try {
      const original = planSchema.parse(JSON.parse(planJson));
      const plan = before.excluded?.length ? reviewPlan(original, before.turn.storyboardSource, before.excluded).plan : original;
      const result = compose(before.base, compositionScope(before.turn), plan, images, false, before);
      return { after: { ...before, ...reviewComposition(plan, result), images, plan, after: true } };
    } catch {
      return { error: "Les corrections ne sont plus compatibles avec ce projet." };
    }
  }, [before, planJson, images, stage]);
  const after = projected?.after;
  const error = corrected.error ?? projected?.error ?? direction?.error ?? (problem?.id === id ? problem?.error : undefined);
  const partial = !!before?.excluded?.length;
  const loadingAlternative = !!before && !!planJson && !images && !corrected.error;
  const pending = loadingAlternative ||
    (eligible && !error && !partial && stage !== "review" && stage !== "complete" && stage !== "failed");
  const fingerprint = direction?.fingerprint;

  // If the tab closes, the durable state says which render is still needed. The
  // server claims the stage atomically even if two clients finish painting together.
  useEffect(() => {
    if (!id || !before || !pending || (stage && (stage !== "proposed" || !after))) return;
    let cancelled = false;
    async function send(proposal: Proposal, turnId: Turn["_id"]) {
      const { images, signature } = await render(proposal);
      if (cancelled) return;
      if (fingerprint && signature !== fingerprint) throw new Error("La planche a changé depuis l’analyse. Vérifiez la version initiale.");
      if (after) images.push(...await Promise.all(after.pages.map(pageReference)));
      if (cancelled) return;
      const renders = await Promise.all(images.map(image => uploadJpeg(proposal.draftKey, image)));
      if (cancelled) return;
      await begin({
        id: turnId, renders, compare: !!after, fingerprint: signature, geometry: JSON.stringify(geometry(after ?? proposal)),
        warnings: [...(after ?? proposal).checks.values()].some(check => !!check.warnings.length),
      });
    }
    void send(before, id).catch(cause => {
      if (!cancelled) setProblem({ id, error: comicActionMessage(cause, "Analyse visuelle indisponible. La composition initiale reste accessible.") });
    });
    return () => { cancelled = true; };
  }, [before, after, begin, pending, id, stage, fingerprint]);

  const selected = choice?.id === id ? choice?.after : direction?.preferAfter;
  const comparison = id && after && !pending && canSelectAfter(direction) ? {
    before: before!.pages, after: after.pages, selected: !!selected, recommended: direction?.preferAfter,
    choose: (value: boolean) => setChoice({ id, after: value }),
  } : undefined;
  return { current: comparison?.selected ? after : before, comparison, pending, error, eligible };
}
