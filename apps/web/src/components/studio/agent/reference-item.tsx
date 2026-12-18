import { useState } from "react";
import { useMutation } from "convex/react";
import { Palette, PencilLine, Trash2, UserRound } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { IconButton } from "../studio-controls";
import { SavedImage } from "./thumbnail";
import type { Card } from "./types";

export function ReferenceItem({ card, draftKey, edit }: { card: Card; draftKey: string; edit: () => void }) {
  const remove = useMutation(api.agent.studio.removeCard);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const Icon = card.kind === "style" ? Palette : UserRound;

  return (
    <li className="rounded-lg border bg-card p-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Modifier ${card.name}`}
          disabled={busy}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md p-1 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          onClick={edit}
        >
          {card.image ? (
            <SavedImage draftKey={draftKey} file={card.image} alt="" className="size-10" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground">
              <Icon aria-hidden="true" className="size-4" />
            </span>
          )}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] leading-5 font-semibold">{card.name}</span>
            <span className="line-clamp-2 text-[11px] leading-4 wrap-anywhere text-muted-foreground">
              {card.description || (card.image ? "Image de référence" : "Ajouter une description")}
            </span>
          </span>
          <PencilLine aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground group-hover:text-primary" />
        </button>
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
          <p className="text-xs font-medium wrap-anywhere">Supprimer « {card.name} » du projet ?</p>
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
                  await remove({ draftKey, id: card._id });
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
