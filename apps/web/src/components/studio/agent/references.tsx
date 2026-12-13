import { useState } from "react";
import { useMutation } from "convex/react";
import { ChevronRight, Palette, Plus, Trash2, UserRound } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { IconButton } from "../studio-controls";
import { ReferenceForm } from "./reference-form";
import { SavedImage } from "./thumbnail";
import type { Card } from "./types";

type Props = { draftKey: string; cards: Card[]; selection?: Blob | string; close: () => void };

function RemoveReference({ card, draftKey }: { card: Card; draftKey: string }) {
  const remove = useMutation(api.agent.studio.removeCard);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(value) => {
        if (!busy) setOpen(value);
      }}
    >
      <AlertDialogTrigger
        render={
          <IconButton
            label={"Supprimer " + card.name}
            className="shrink-0 hover:bg-destructive/5 hover:text-destructive"
          />
        }
      >
        <Trash2 aria-hidden="true" />
      </AlertDialogTrigger>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] rounded-lg sm:max-w-sm">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle>Supprimer cette fiche ?</AlertDialogTitle>
          <AlertDialogDescription>
            L’agent ne recevra plus la fiche « {card.name} » lors des prochaines demandes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-md" disabled={busy}>
            Annuler
          </AlertDialogCancel>
          <AlertDialogAction
            className="cursor-pointer rounded-md"
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await remove({ draftKey, id: card._id });
                setOpen(false);
              } catch {
                toast.error("Suppression impossible.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Suppression…" : "Supprimer la fiche"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function References({ draftKey, cards, selection, close }: Props) {
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[85dvh] gap-0 overflow-y-auto rounded-lg p-0 sm:max-w-md">
        <DialogHeader className="gap-1.5 border-b px-5 pt-4 pr-11 pb-4">
          <DialogTitle className="comic-type section-title text-xl">
            {editing === "new" ? "Nouvelle fiche" : editing ? "Modifier la fiche" : "Personnages et style"}
          </DialogTitle>
          <DialogDescription>
            {editing
              ? "Décrivez les traits à conserver d’une planche à l’autre."
              : "L’agent utilise ces fiches comme références pour ce projet."}
          </DialogDescription>
        </DialogHeader>
        {editing ? (
          <ReferenceForm
            initial={editing === "new" ? undefined : editing}
            draftKey={draftKey}
            selection={selection}
            back={() => setEditing(null)}
          />
        ) : (
          <>
            {cards.length > 0 ? (
              <ul className="divide-y px-5">
                {cards.map((card) => {
                  const Icon = card.kind === "style" ? Palette : UserRound;
                  return (
                    <li key={card._id} className="flex items-center gap-1 py-2">
                      <button
                        type="button"
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                        onClick={() => setEditing(card)}
                      >
                        {card.image ? (
                          <SavedImage draftKey={draftKey} file={card.image} alt="" className="size-10" />
                        ) : (
                          <span className="grid size-10 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground">
                            <Icon aria-hidden="true" className="size-4" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] leading-5 font-semibold">{card.name}</p>
                          <p className="text-[11px] leading-4 text-muted-foreground">
                            {card.kind === "style" ? "Style" : "Personnage"}
                          </p>
                        </div>
                        <ChevronRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-muted-foreground"
                        />
                      </button>
                      <RemoveReference card={card} draftKey={draftKey} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-5 py-5 text-[13px] leading-5 text-muted-foreground">
                Ajoutez une première fiche pour partager l’apparence d’un personnage ou le style des
                illustrations.
              </p>
            )}
            <DialogFooter className="flex-row items-center justify-between border-t px-5 py-3 sm:justify-between">
              <span className="text-xs text-muted-foreground tabular-nums">{cards.length} / 8 fiches</span>
              <Button
                variant="secondary"
                className="rounded-md font-semibold"
                disabled={cards.length >= 8}
                onClick={() => setEditing("new")}
              >
                <Plus aria-hidden="true" /> Ajouter une fiche
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
