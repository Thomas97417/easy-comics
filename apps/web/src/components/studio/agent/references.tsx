import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ArrowLeft, ChevronRight, Palette, Plus, Trash2, UserRound } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { IconButton } from "../studio-controls";
import { ReferenceForm } from "./reference-form";
import { SavedImage } from "./thumbnail";
import type { Card } from "./types";

type Props = { id: string; draftKey: string; cards: Card[]; selection?: Blob | string; close: () => void };

function ReferenceItem({ card, draftKey, edit }: { card: Card; draftKey: string; edit: () => void }) {
  const remove = useMutation(api.agent.studio.removeCard);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const Icon = card.kind === "style" ? Palette : UserRound;

  return (
    <li className="py-1.5">
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={busy}
          className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md p-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          onClick={edit}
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
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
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
        <div className="mx-2 mb-1 flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/5 p-2">
          <p className="text-xs font-medium">Supprimer cette fiche ?</p>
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

export function References({ id, draftKey, cards, selection, close }: Props) {
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = `${id}-title`;

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [editing]);

  function back() {
    if (editing) setEditing(null);
    else close();
  }

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.stopPropagation();
        back();
      }}
    >
      <header className="flex shrink-0 items-center gap-2 border-b bg-card px-3 py-2">
        <IconButton label={editing ? "Retour aux références" : "Retour à la conversation"} onClick={back}>
          <ArrowLeft aria-hidden="true" />
        </IconButton>
        <h2 id={titleId} ref={heading} tabIndex={-1} className="comic-type section-title text-lg outline-none">
          {editing === "new" ? "Nouvelle fiche" : editing ? "Modifier la fiche" : "Personnages et style"}
        </h2>
      </header>
      {editing ? (
        <ReferenceForm
          initial={editing === "new" ? undefined : editing}
          draftKey={draftKey}
          selection={selection}
          back={back}
        />
      ) : (
        <>
          <div className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
            {cards.length > 0 ? (
              <ul className="divide-y">
                {cards.map((card) => (
                  <ReferenceItem key={card._id} card={card} draftKey={draftKey} edit={() => setEditing(card)} />
                ))}
              </ul>
            ) : (
              <p className="py-4 text-[13px] leading-5 text-pretty text-muted-foreground">
                Ajoutez une fiche pour guider l’agent sur l’apparence d’un personnage ou le style des illustrations.
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center justify-between gap-2 border-t px-4 py-2.5">
            <span className="text-xs text-muted-foreground tabular-nums">{cards.length} / 8 fiches</span>
            <Button
              type="button"
              variant="secondary"
              className="rounded-md font-semibold"
              disabled={cards.length >= 8}
              onClick={() => setEditing("new")}
            >
              <Plus aria-hidden="true" /> Ajouter une fiche
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
