import { useState } from "react";
import { useMutation } from "convex/react";
import { ArrowUpRight, ChevronRight, PencilLine, Sparkles, Trash2 } from "lucide-react";
import type { Appearance } from "@/lib/comic/story/appearances";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { IconButton } from "../../studio-controls";
import type { Card } from "../../agent/types";
import { CardThumbnail } from "./visual-cards";
import { useStory } from "../story-studio";

type Props = {
  card: Card;
  draftKey: string;
  seriesId?: string;
  edit: () => void;
  appearances?: Appearance[];
};

export function VisualItem({ card, draftKey, seriesId, edit, appearances }: Props) {
  const { show } = useStory();
  const remove = useMutation(api.agent.studio.removeCard);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <li className="rounded-lg border bg-background/50 p-1">
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={`Modifier ${card.name}`}
          aria-description={card.enabled ? "Fiche jointe à l’IA" : "Fiche non jointe à l’IA"}
          title={`Modifier ${card.name}`}
          disabled={busy}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-md p-1 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          onClick={edit}
        >
          <span className="relative shrink-0">
            <CardThumbnail card={card} draftKey={draftKey} />
            <span className="absolute inset-0 hidden place-items-center rounded-md bg-accent/90 text-primary group-hover:grid group-focus-visible:grid">
              <PencilLine aria-hidden="true" className="size-4" />
            </span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex items-center justify-between gap-1">
              <span className="truncate text-[13px] leading-5 font-semibold">{card.name}</span>
              <span className={card.enabled ? "flex shrink-0 items-center gap-1 rounded bg-accent px-1.5 text-[10px] font-medium text-accent-foreground" :
                "shrink-0 text-[10px] text-muted-foreground"}>
                {card.enabled ? <><Sparkles className="size-3" /> Jointe</> : "Non jointe"}
              </span>
            </span>
            <span className="line-clamp-2 text-[11px] leading-4 wrap-anywhere text-muted-foreground">
              {card.description || (card.image ? "Image de référence" : "Ajouter une description")}
            </span>
          </span>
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
      {appearances && <details className="group px-1 text-[11px]">
        <summary className="flex cursor-pointer list-none items-center gap-1 py-1 font-medium text-muted-foreground hover:text-primary">
          <ChevronRight className="size-3.5 group-open:rotate-90" />
          {appearances.length} apparition{appearances.length > 1 && "s"}
        </summary>
        {appearances.map(({ id, title, view }) => (
          <button type="button" key={view + id} onClick={() => show(view, id)}
            className="flex w-full cursor-pointer items-center justify-between gap-1 rounded p-1.5 text-left hover:bg-muted">
            <span className="truncate">{view === "series" ? "Série" : view === "chapter" ? "Chapitre" : "Dialogues"} · {title}</span>
            <ArrowUpRight className="size-3.5 shrink-0" />
          </button>
        ))}
      </details>}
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
                  await remove({ draftKey, seriesId, id: card._id });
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
