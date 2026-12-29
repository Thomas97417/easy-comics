import { PencilLine, Wrench } from "lucide-react";
import { planningLabels, type PlanningUsage } from "@my-better-t-app/backend/agent/activity";
import type { ActivityStep } from "@/lib/comic/agent/activity";
import type { Turn } from "./types";

type Draft = NonNullable<PlanningUsage["draft"]>;

const draftLabels = {
  layout: "Découpage",
  artwork: "Écriture des scènes",
  lettering: "Lettrage",
  graphics: "Effets et onomatopées",
  edit: "Préparation des modifications",
} satisfies Record<Draft["kind"], string>;

export function liveTitle(turn: Turn, expanded: boolean, running?: ActivityStep) {
  const usage = turn.planningUsage;
  if (turn.pauseRequested) return "Arrêt après l’appel en cours…";
  if (running?.repair) return "Correction automatique en cours…";
  const tool = usage?.preparingTool ?? running?.tool;
  if (tool === "proposeSeries" || tool === "proposeStoryChanges" || tool === "proposeReferences" || tool === "readStoryGraph" ||
      tool === "readStoryNodes" || tool === "readReferences" || tool === "searchSeries") return planningLabels[tool] + "…";
  if (running && (!expanded || turn.status !== "planning")) return running.label + "…";
  if (usage?.preparingTool) return "Préparation d’un outil…";
  if (running?.toolCall) return "Consultation de l’atelier…";
  if (usage?.draft) return draftLabels[usage.draft.kind] + " en cours…";
  if (running && usage) return running.label + "…";
  if (turn.partial) return "Rédaction de la réponse…";
  if (usage?.liveNote) return "Choix créatif en cours…";
  if (turn.operations?.some(op => op.tool !== "illustration" && op.toolCall && op.status === "done"))
    return "Préparation de la réponse…";
  return usage ? "En attente du modèle…" : "Préparation de la proposition…";
}

export function PendingTool({ tool }: { tool: NonNullable<PlanningUsage["preparingTool"]> }) {
  return (
    <div className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
      <Wrench aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span>{planningLabels[tool]} · <code className="text-[11px]">{tool}</code></span>
    </div>
  );
}

export function DraftActivity({ draft, live }: { draft: Draft; live?: boolean }) {
  return (
    <div className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground">
      <PencilLine aria-hidden className="mt-0.5 size-3.5 shrink-0" />
      <span>
        <span className="font-medium text-foreground">{live ? "Brouillon de l’étape" : "Brouillon non validé"}</span>
        {" · "}{draft.detail}
      </span>
    </div>
  );
}
