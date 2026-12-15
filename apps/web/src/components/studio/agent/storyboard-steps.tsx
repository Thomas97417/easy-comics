import {
  Download,
  FileText,
  Frame,
  Image,
  Layers3,
  LayoutGrid,
  MessageSquare,
  ScanLine,
  Type,
} from "lucide-react";
import { isImageCommand, toolLabels, type AgentCommand } from "@my-better-t-app/backend/agent/commands";
import type { StoryboardStep } from "@/lib/comic/agent/storyboard";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { fetchImage, type FileId } from "@/lib/comic/agent/files";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { AnnotationBlock } from "./storyboard-annotation";
import { ImageGallery } from "./image-gallery";
import { Choice } from "./storyboard-review";
import type { PlanReview } from "./use-plan-review";
import type { StoryboardDraft } from "./use-storyboard-draft";

const stepIcons = {
  createPage: FileText,
  createLayout: LayoutGrid,
  generateImage: Image,
  editImage: ScanLine,
  addBubble: MessageSquare,
  addText: Type,
  updateLayer: Frame,
  groupLayers: Layers3,
} satisfies Record<AgentCommand["tool"], typeof Image>;

function editable(command: AgentCommand) {
  if (isImageCommand(command)) return command.prompt;
  if (command.tool === "updateLayer") return command.patch.text;
  if ("text" in command) return command.text;
}

function description(command: AgentCommand) {
  if (command.tool === "updateLayer") {
    const patch = command.patch;
    return (
      [
        patch.name && "Renommer en " + patch.name,
        (patch.font || patch.fontSize || patch.align) && "Typographie",
        (patch.color || patch.fill) && "Couleurs",
        (patch.border !== undefined || patch.borderColor || patch.radius !== undefined) && "Contour",
        patch.opacity !== undefined && "Opacité " + patch.opacity + " %",
        (patch.flipX !== undefined || patch.flipY !== undefined) && "Retournement",
        patch.preset && bubblePresets.find((item) => item.id === patch.preset)?.name,
        patch.bubbleTail && "Queue de bulle",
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

async function download(draftKey: string, file: FileId, number: number) {
  try {
    const blob = await fetchImage(draftKey, file);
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
  editing: boolean;
  draft?: StoryboardDraft;
  review?: PlanReview;
  originals?: ReadonlyMap<string, Blob | string>;
};

export function StoryboardSteps({ steps, pageName, section, onMap, outputs, draftKey, editing, draft, review, originals }: StepProps & {
  steps: StoryboardStep[];
  pageName: string;
  section?: string;
  onMap: boolean;
}) {
  const changes = draft?.changes ?? {};
  const occurrences = new Map<string, number>();
  return (
    <ol aria-label="Étapes de la proposition" className="divide-y px-4">
      {steps.map(({ command, index, illustration, target, before }) => {
        const value = editable(command);
        const drawing = isImageCommand(command);
        const output = illustration && outputs[illustration - 1];
        const original = command.tool === "editImage" && originals?.get(command.id);
        const label = toolLabels[command.tool];
        const occurrence = (occurrences.get(label) ?? 0) + 1;
        occurrences.set(label, occurrence);
        const preset = command.tool === "addBubble" && bubblePresets.find((p) => p.id === command.preset);
        const Icon = stepIcons[command.tool];
        const detail = description(command);
        const title = [pageName, section, label + " " + occurrence].filter(Boolean).join(" · ");
        const refused = review?.excluded.includes(String(index));
        return (
          <li key={index}>
            <AnnotationBlock
              draft={draft}
              target={{
                pageId: command.pageId,
                commandIndex: index,
                label: title,
              }}
              className={refused ? "-mx-4 bg-muted/40 px-4 py-3.5" : "-mx-4 px-4 py-3.5"}
              heading={
                <div className="flex min-w-0 flex-1 items-center gap-2 text-xs font-semibold">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{label}{occurrence > 1 && " " + occurrence}</span>
                  {(preset || target) && (
                    <span className="truncate font-normal text-muted-foreground">{preset ? preset.name : target}</span>
                  )}
                  {output && (
                    <IconButton
                      label={"Télécharger l’illustration " + illustration}
                      className="-my-1.5 ml-auto size-7"
                      onClick={() => void download(draftKey, output, illustration)}
                    >
                      <Download aria-hidden="true" />
                    </IconButton>
                  )}
                  {review && <Choice review={review} keys={[String(index)]} label={title} />}
                </div>
              }
            >
              {original && output ? (
                <div className="max-w-64">
                  <div className="grid grid-cols-2 gap-2 pb-1 text-[11px] text-muted-foreground">
                    <span>Avant</span><span>Proposition</span>
                  </div>
                  <ImageGallery kind="illustrations" images={[
                    { id: "original", source: { kind: "image", file: original }, title: "Avant · " + (section ?? pageName), variant: "illustration" },
                    { id: output, source: { kind: "saved", draftKey, file: output }, title: "Retouche · " + (section ?? pageName), variant: "illustration" },
                  ]} />
                </div>
              ) : output && command.tool === "editImage" && (
                <ImageGallery
                  kind="illustrations"
                  className={onMap ? "md:hidden" : undefined}
                  images={[{
                    id: output,
                    source: { kind: "saved", draftKey, file: output },
                    title: "Retouche · " + (section ?? pageName),
                    variant: "illustration",
                  }]}
                />
              )}
              {review && before && before !== (changes[index] ?? value) && (
                <p className={cn("text-[13px] leading-5 whitespace-pre-wrap", !refused && "text-muted-foreground line-through")}>
                  <span className="sr-only">Avant · </span>{before}
                </p>
              )}
              {value !== undefined && (editing ? (
                <Textarea
                  className="field-sizing-content min-h-16 rounded-lg bg-background text-[13px] leading-5"
                  rows={drawing ? 5 : 2}
                  maxLength={drawing ? 3000 : 1200}
                  aria-label={`${section ?? pageName} · ${label} ${occurrence}`}
                  aria-invalid={changes[index]?.trim() === ""}
                  value={changes[index] ?? value}
                  onChange={(event) => draft?.edit(index, event.target.value)}
                />
              ) : (
                <p className={cn(
                  "text-[13px] leading-[1.65] whitespace-pre-wrap text-foreground/90 sm:text-sm",
                  refused && "text-muted-foreground line-through",
                )}>
                  {before && <span className="sr-only">Proposition · </span>}
                  {(changes[index] ?? value).trim() || <span className="text-destructive">Champ à compléter</span>}
                </p>
              ))}
              {detail && <p className="text-xs leading-5 text-muted-foreground">{detail}</p>}
            </AnnotationBlock>
          </li>
        );
      })}
    </ol>
  );
}
