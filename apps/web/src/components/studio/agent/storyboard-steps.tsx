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
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { fetchImage, type FileId } from "@/lib/comic/agent/files";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { comicActionMessage } from "@/lib/comic/cloud";
import { IconButton } from "../studio-controls";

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
  if (command.tool === "createPage") return command.name;
  if (command.tool === "updateLayer") return command.patch.text;
  if ("text" in command) return command.text;
}

function description(command: AgentCommand) {
  if (command.tool === "createLayout") {
    const count = command.frames.length;
    return count + (count === 1 ? " case" : " cases");
  }
  if (command.tool === "updateLayer") {
    const patch = command.patch;
    return (
      [
        patch.name && "Renommer en " + patch.name,
        patch.preset && bubblePresets.find((item) => item.id === patch.preset)?.name,
        patch.bubbleTail && "Queue de bulle",
        (patch.x !== undefined || patch.y !== undefined) && "Position",
        (patch.width !== undefined || patch.height !== undefined) && "Dimensions",
        (patch.imagePlacement || patch.fit) && "Cadrage",
        patch.rotation !== undefined && "Rotation " + patch.rotation + "°",
      ]
        .filter(Boolean)
        .join(" · ") || "Ajuster l’apparence de la sélection"
    );
  }
  if (command.tool === "groupLayers") return command.name;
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

export function StoryboardSteps({
  commands,
  outputs,
  draftKey,
  editing,
  changes,
  edit,
}: {
  commands: AgentCommand[];
  outputs: FileId[];
  draftKey: string;
  editing: boolean;
  changes: Record<number, string>;
  edit: (index: number, value: string) => void;
}) {
  let imageNumber = 0;
  return (
    <ol
      aria-label="Étapes de la proposition"
      className="studio-scroll-area max-h-[min(34dvh,16rem)] divide-y overflow-y-auto overscroll-contain [scrollbar-gutter:auto]"
    >
      {commands.map((command, index) => {
        const value = editable(command);
        const drawing = isImageCommand(command);
        const number = drawing ? ++imageNumber : undefined;
        const output = number ? outputs[number - 1] : undefined;
        const label = toolLabels[command.tool] + (number ? " " + number : "");
        const Icon = stepIcons[command.tool];
        return (
          <li key={index} className="px-3 py-2.5">
            <div className="flex min-h-5 items-center gap-1.5">
              <Icon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 text-[11px] leading-4 font-semibold">{label}</span>
              {number && output && (
                <IconButton
                  label={"Télécharger l’illustration " + number}
                  className="-my-1 size-6 shrink-0"
                  onClick={() => void download(draftKey, output, number)}
                >
                  <Download aria-hidden="true" className="size-3.5" />
                </IconButton>
              )}
            </div>
            {editing && value !== undefined ? (
              <Textarea
                className="mt-1.5 bg-background px-2 py-1.5 text-xs leading-5"
                rows={drawing ? 3 : 2}
                aria-label={number ? label : label + " " + (index + 1)}
                value={changes[index] ?? value}
                onChange={(event) => edit(index, event.target.value)}
              />
            ) : (
              <p className="mt-0.5 whitespace-pre-wrap text-xs leading-5 text-muted-foreground">
                {changes[index] ?? value ?? description(command)}
              </p>
            )}
          </li>
        );
      })}
    </ol>
  );
}
