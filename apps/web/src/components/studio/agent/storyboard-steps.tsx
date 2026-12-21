import { useContext } from "react";
import {
  ChevronRight,
  Download,
  FileText,
  Frame,
  Image,
  Layers3,
  Ungroup,
  Scaling,
  LayoutGrid,
  MessageSquare,
  ArrowUpDown,
  ArrowUpLeft,
  Blend,
  Scissors,
  Zap,
  ScanLine,
  SlidersHorizontal,
  Type,
} from "lucide-react";
import { isImageCommand, type AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { newFrameIds } from "@my-better-t-app/backend/agent/cuts";
import { effects } from "@my-better-t-app/backend/graphic-presets";
import { shapes } from "@my-better-t-app/backend/panel-shapes";
import type { StoryboardStep } from "@/lib/comic/agent/storyboard";
import { describeLettering, describePageSettings, storyboardItems } from "@/lib/comic/agent/storyboard-content";
import { toast } from "@/components/ui/toast";
import type { FileId } from "@/lib/comic/agent/files";
import { readAgentImage, type ImageSession } from "@/lib/comic/agent/image-cache";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { ImageGallery } from "./image-gallery";
import { AgentImageSession } from "./image-session";
import { AnnotationZone, type Selection } from "./storyboard-selection";
import { Omitted } from "./storyboard-review";
import type { PlanReview } from "./use-plan-review";
import type { StoryboardDraft } from "./use-storyboard-draft";

const stepIcons = {
  createPage: FileText,
  updatePage: SlidersHorizontal,
  createLayout: LayoutGrid,
  generateImage: Image,
  editImage: ScanLine,
  addBubble: MessageSquare,
  addText: Type,
  addSound: Zap,
  addEffect: Blend,
  cutPanel: Scissors,
  placeInPanel: Frame,
  removeFromPanel: ArrowUpLeft,
  moveLayer: ArrowUpDown,
  updateLayer: Frame,
  groupLayers: Layers3,
  transformGroup: Scaling,
  ungroupLayers: Ungroup,
} satisfies Record<AgentCommand["tool"], typeof Image>;

function description(command: AgentCommand) {
  if (command.tool === "updatePage") return describePageSettings(command.patch);
  if (command.tool === "addBubble" || command.tool === "addText") return describeLettering(command);
  if (command.tool === "cutPanel") {
    const count = newFrameIds(command).length + 1;
    const mode = command.groupAfterCut === false ? "indépendantes" : "groupées";
    return `${count} cases ${mode} · Espacement de ${command.gap} px`;
  }
  if (command.tool === "ungroupLayers") return "Conserver les cases et leurs contenus séparément";
  if (command.tool === "transformGroup") return [
    command.scale !== undefined && `Échelle ${Number((command.scale * 100).toFixed(2))} %`,
    command.rotation !== undefined && `Rotation ${command.rotation}°`,
    (command.dx !== undefined || command.dy !== undefined) && `Déplacement X ${command.dx ?? 0} px, Y ${command.dy ?? 0} px`,
  ].filter(Boolean).join(" · ");
  if (command.tool === "placeInPanel") return command.overflow ? "Débordement autorisé" : "Limité à la case";
  if (command.tool === "removeFromPanel") return "Placer au-dessus de la case";
  if (command.tool === "moveLayer") return command.side === "above" ? "Placer devant" : "Placer derrière";
  if (command.tool === "addEffect") {
    const preset = effects.find((item) => item.style.pattern === command.effect.pattern);
    return [preset?.name, command.opacity !== undefined && `Opacité ${command.opacity} %`].filter(Boolean).join(" · ");
  }
  if (command.tool === "updateLayer") {
    const patch = command.patch;
    return (
      [
        patch.name && "Renommer en " + patch.name,
        describeLettering(patch),
        (patch.color || patch.fill) && "Couleurs",
        (patch.border !== undefined || patch.borderColor || patch.radius !== undefined) && "Contour",
        patch.opacity !== undefined && "Opacité " + patch.opacity + " %",
        (patch.flipX !== undefined || patch.flipY !== undefined) && "Retournement",
        patch.preset && bubblePresets.find((item) => item.id === patch.preset)?.name,
        patch.polygon && "Forme personnalisée",
        patch.shape && shapes.find((item) => item.id === patch.shape)?.name,
        patch.effect && (effects.find((item) => item.style.pattern === patch.effect?.pattern)?.name ?? "Réglages de l’effet"),
        (patch.sound || patch.soundPreset) && "Style de l’onomatopée",
        patch.textStroke && "Contour du texte",
        patch.verticalAlign && "Alignement vertical",
        patch.overflow !== undefined && (patch.overflow ? "Débordement autorisé" : "Limité à la case"),
        patch.hidden !== undefined && (patch.hidden ? "Masquer" : "Afficher"),
        patch.locked && "Verrouiller",
        (patch.x !== undefined || patch.y !== undefined) && "Position",
        (patch.width !== undefined || patch.height !== undefined) && "Dimensions",
        (patch.imagePlacement || patch.fit) && "Cadrage",
        patch.rotation !== undefined && "Rotation " + patch.rotation + "°",
      ]
        .filter(Boolean)
        .join(" · ")
    );
  }
  return "";
}

async function download(session: ImageSession | null, draftKey: string, file: FileId, number: number) {
  try {
    const blob = await readAgentImage(session, draftKey, file);
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download =
      "Illustration " + number + "." + ({ "image/jpeg": "jpg", "image/webp": "webp" }[blob.type] ?? "png");
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch (error) {
    toast.error(comicActionMessage(error, "Impossible de télécharger cette illustration."));
  }
}

export type StepProps = {
  outputs: FileId[];
  draftKey: string;
  draft?: StoryboardDraft;
  review?: PlanReview;
  originals?: ReadonlyMap<string, Blob | string>;
};

function Scene({ prompt, scene }: { prompt: string; scene?: string }) {
  // A manual change or a legacy plan may have no matching reading copy.
  if (!scene && prompt.length <= 220) return <p className="whitespace-pre-wrap">{prompt}</p>;
  return (
    <div className="space-y-1.5">
      {scene ? <p>{scene}</p> : <p className="line-clamp-3 group-has-[details[open]]/step:hidden">{prompt}</p>}
      <details className="group/prompt">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 group-open/prompt:rotate-90" aria-hidden="true" />
          Prompt complet
        </summary>
        <p className="mt-1 rounded-lg bg-background p-3 text-[13px] leading-relaxed whitespace-pre-wrap">{prompt}</p>
      </details>
    </div>
  );
}

export function StoryboardSteps({ selection, steps, pageName, section, outputs, draftKey, draft, review, originals }: StepProps & {
  selection?: Selection;
  steps: StoryboardStep[];
  pageName: string;
  section?: string;
}) {
  const session = useContext(AgentImageSession);
  return (
    <ol aria-label="Contenu proposé" className="space-y-5">
      {storyboardItems(steps).map(({ command, index, label, value, illustration, target, before }) => {
        const output = illustration && outputs[illustration - 1];
        const original = command.tool === "editImage" && originals?.get(command.id);
        const Icon = stepIcons[command.tool];
        const detail = description(command);
        const text = draft?.changes[index]?.trim() || value;
        const excluded = review?.excluded.includes(String(index));
        if (excluded && review && !output) return (
          <li key={index} inert={!!selection}><Omitted review={review} keys={[String(index)]} label={label} /></li>
        );
        return (
          <li key={index} className="group/step relative text-sm leading-relaxed">
            {selection && <AnnotationZone selection={selection} index={index} />}
            <div className="space-y-2" inert={!!selection}>
              <div className={cn("flex items-center gap-2 text-[13px] font-semibold text-muted-foreground", selection && "pr-6")}>
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {excluded && review
                  ? <Omitted review={review} keys={[String(index)]} label={label} />
                  : <span>{label}</span>}
                {target && <span className="truncate font-normal">{target}</span>}
                {output && !selection && (
                  <IconButton
                    label={"Télécharger l’illustration " + illustration}
                    className="-my-1.5 ml-auto size-7"
                    onClick={() => void download(session, draftKey, output, illustration)}
                  >
                    <Download aria-hidden="true" />
                  </IconButton>
                )}
              </div>
              {output && (
                <div className={original ? "max-w-80" : "max-w-44"}>
                  {original && <div className="grid grid-cols-2 gap-2 pb-1 text-[11px] text-muted-foreground">
                    <span>Avant</span><span>Proposition</span>
                  </div>}
                  <ImageGallery kind="illustrations" className={original ? undefined : "grid-cols-1"} images={[
                    ...original ? [{
                      id: "original", source: { kind: "image" as const, file: original },
                      title: "Avant · " + (section ?? pageName), variant: "illustration" as const,
                    }] : [],
                    {
                      id: output, source: { kind: "saved", draftKey, file: output },
                      title: label + " · " + (section ?? pageName), variant: "illustration",
                    },
                  ]} />
                </div>
              )}
              {review && before && before !== text && (
                <p className="whitespace-pre-wrap text-muted-foreground line-through">
                  <span className="sr-only">Avant · </span>{before}
                </p>
              )}
              {text && (isImageCommand(command) ? (
                <Scene prompt={text} scene={text === command.prompt ? command.scene : undefined} />
              ) : (
                <p className={cn(
                  "whitespace-pre-wrap",
                  command.tool === "addBubble" && "relative mb-3 w-fit max-w-full rounded-2xl border-2 border-brand-foreground bg-white px-4 py-2 font-medium text-brand-foreground after:absolute after:-bottom-2 after:left-6 after:size-3.5 after:rotate-45 after:skew-x-[-12deg] after:border-r-2 after:border-b-2 after:border-brand-foreground after:bg-white",
                )}>
                  {before && <span className="sr-only">Proposition · </span>}{text}
                </p>
              ))}
              {detail && <p className="text-xs leading-5 text-muted-foreground">{detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
