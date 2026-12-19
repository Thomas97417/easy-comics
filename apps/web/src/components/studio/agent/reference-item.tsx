import { useState } from "react";
import { useMutation } from "convex/react";
import { PencilLine, Trash2, type LucideIcon } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { SavedImage } from "./thumbnail";
import type { Card } from "./types";

type Props = {
  card: Card;
  icon: LucideIcon;
  draftKey: string;
  seriesId?: string;
  edit: () => void;
  onCardChange?: (card: Card, enabled: boolean) => void;
};

export function ReferenceItem({ card, icon: Icon, draftKey, seriesId, edit, onCardChange }: Props) {
  const remove = useMutation(api.agent.studio.removeCard);
  const enabled = card.enabled !== false;
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <li className={cn("rounded-lg border p-1", enabled ? "bg-card" : "bg-muted/30")}>
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Modifier ${card.name}`}
          title={`Modifier ${card.name}`}
          disabled={busy}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md p-1 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          onClick={edit}
        >
          <span className="relative shrink-0">
            {card.image ? (
              <SavedImage draftKey={card.draftKey ?? draftKey} file={card.image} alt="" className={cn("size-10", !enabled && "opacity-60 grayscale")} />
            ) : (
              <span className="grid size-10 place-items-center rounded-md border bg-muted text-muted-foreground">
                <Icon aria-hidden="true" className="size-4" />
              </span>
            )}
            <span className="absolute inset-0 hidden place-items-center rounded-md bg-accent/90 text-primary group-hover:grid group-focus-visible:grid">
              <PencilLine aria-hidden="true" className="size-4" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] leading-5 font-semibold">{card.name}</span>
            <span className="line-clamp-2 text-[11px] leading-4 wrap-anywhere text-muted-foreground">
              {!enabled ? "Désactivée" : card.description || (card.image ? "Image de référence" : "Ajouter une description")}
            </span>
          </span>
        </button>
        <Switch
          className="mx-1.5 after:-inset-x-1.5"
          aria-label={`Utiliser la fiche « ${card.name} »`}
          checked={enabled}
          disabled={busy || !onCardChange}
          onCheckedChange={(enabled) => onCardChange?.(card, enabled)}
        />
        <IconButton
          label={`Supprimer ${card.name}`}
          aria-expanded={confirming}
          disabled={busy}
          className="hover:bg-destructive/5 hover:text-destructive"
          onClick={() => setConfirming(!confirming)}
        >
          <Trash2 aria-hidden="true" />
        </IconButton>
      </div>
      {confirming && (
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2">
          <p className="text-xs font-medium wrap-anywhere">
            Supprimer « {card.name} » {seriesId ? "de tous les chapitres de la série" : "du projet"} ?
          </p>
          <div className="ml-auto flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="rounded-md"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              Annuler
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="xs"
              className="rounded-md"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await remove({ draftKey, seriesId, id: card._id,
                    previousText: seriesId && card.kind === "story" ? card.description : undefined });
                  setConfirming(false);
                } catch {
                  toast.error("Suppression impossible.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? "Suppression…" : "Supprimer"}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
