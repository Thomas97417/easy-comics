import { useState } from "react";
import { useMutation } from "convex/react";
import { Check, Download, PencilLine } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import {
  imageModels,
  isImageCommand,
  toolLabels,
  type AgentCommand,
  type AgentPlan,
} from "@my-better-t-app/backend/agent/commands";
import { revisePlan } from "@my-better-t-app/backend/agent/validate";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { fetchImage, type FileId } from "@/lib/comic/agent/files";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import { IconButton } from "../studio-controls";
import type { Turn } from "./types";

export function money(cost: number) {
  return Intl.NumberFormat("fr-FR", { style: "currency", currency: "USD", maximumFractionDigits: 4 }).format(
    cost,
  );
}
function editable(c: AgentCommand) {
  if (isImageCommand(c)) return c.prompt;
  if (c.tool === "createPage") return c.name;
  if (c.tool === "updateLayer") return c.patch.text;
  if ("text" in c) return c.text;
}
function description(c: AgentCommand) {
  if (c.tool === "createLayout") return c.frames.length + " cases";
  if (c.tool === "updateLayer") {
    const p = c.patch;
    return (
      [
        p.name && "Renommer en " + p.name,
        p.preset && "Bulle · " + bubblePresets.find((item) => item.id === p.preset)?.name,
        (p.x !== undefined || p.y !== undefined) && "Position",
        (p.width !== undefined || p.height !== undefined) && "Dimensions",
        (p.imagePlacement || p.fit) && "Cadrage",
        p.rotation !== undefined && "Rotation " + p.rotation + "°",
      ]
        .filter(Boolean)
        .join(" · ") || "Ajuster l’apparence de la sélection"
    );
  }
  if (c.tool === "groupLayers") return c.name;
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
  } catch {
    toast.error("Impossible de télécharger cette illustration.");
  }
}

export function Storyboard({
  draftKey,
  turn,
  plan,
  check,
  run,
  busy,
}: {
  draftKey: string;
  turn: Turn;
  plan: AgentPlan;
  check: (plan: AgentPlan) => void;
  run: (fn: () => Promise<unknown>) => void;
  busy: boolean;
}) {
  const [changes, setChanges] = useState<Record<number, string>>({});
  const approve = useMutation(api.agent.turns.approve);
  const drawings = plan.commands.filter(isImageCommand);
  const count = drawings.length;
  const model = imageModels[turn.settings.imageModel as keyof typeof imageModels];
  const pending = turn.status === "approval";
  const [editing, setEditing] = useState(false);
  return (
    <div className="rounded-xl border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">
          {count ? "Découpage" : "Actions"} · {plan.commands.length}
        </span>
        {pending && (
          <Button
            variant="ghost"
            size="xs"
            className="cursor-pointer rounded-md text-primary"
            onClick={() => setEditing(!editing)}
          >
            {editing ? <Check /> : <PencilLine />}
            {editing ? "Terminé" : "Modifier"}
          </Button>
        )}
      </div>
      <details open={pending || undefined} className="mt-1.5">
        <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground">
          Détail des actions
        </summary>
        <ol className="mt-2 grid max-h-72 gap-2 overflow-y-auto overscroll-contain pr-1">
          {plan.commands.map((c, index) => {
            const value = editable(c);
            const position = isImageCommand(c) ? drawings.indexOf(c) : -1;
            const output = turn.outputs[position];
            return (
              <li key={index} className="border-t pt-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-primary">
                    {toolLabels[c.tool]}
                    {position >= 0 && " " + (position + 1)}
                  </span>
                  {output && (
                    <IconButton
                      label={"Télécharger l’illustration " + (position + 1)}
                      onClick={() => void download(draftKey, output, position + 1)}
                    >
                      <Download />
                    </IconButton>
                  )}
                </div>
                {pending && editing && value !== undefined ? (
                  <Textarea
                    className="mt-1 text-xs"
                    rows={isImageCommand(c) ? 4 : 2}
                    aria-label={toolLabels[c.tool] + " " + (index + 1)}
                    value={changes[index] ?? value}
                    onChange={(e) => setChanges({ ...changes, [index]: e.target.value })}
                  />
                ) : (
                  <p className="whitespace-pre-wrap break-words leading-5">
                    {changes[index] ?? value ?? description(c)}
                  </p>
                )}
              </li>
            );
          })}
        </ol>
      </details>
      {count > 0 && (
        <p className="mt-2 border-t pt-2 text-[11px] text-muted-foreground">
          {model} · {count} image{count > 1 ? "s" : ""} ·{" "}
          {turn.imagePrice !== undefined ? "≈ " + money(turn.imagePrice * count) : "coût variable"} hors chat
        </p>
      )}
      {pending && (
        <Button
          disabled={busy}
          className="mt-2 w-full cursor-pointer rounded-lg"
          onClick={() =>
            run(async () => {
              const edits = Object.entries(changes).map(([i, value]) => ({ index: Number(i), value }));
              check(revisePlan(plan, edits));
              await approve({ id: turn._id, changes: edits });
            })
          }
        >
          Valider et générer {count} image{count > 1 ? "s" : ""}
        </Button>
      )}
    </div>
  );
}
