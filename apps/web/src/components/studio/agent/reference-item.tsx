import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { CardThumbnail } from "../script/series-guide/visual-cards";
import { MessageImagePreview } from "./message-image-preview";
import type { ReferencePreview } from "./reference-preview";
import { SavedImage } from "./thumbnail";
import type { Card } from "./types";

export function ReferenceItem({ card, preview }: { card: Card; preview: ReferencePreview }) {
  const [expanded, setExpanded] = useState(false);
  const { draftKey, busy, onCardChange } = preview;
  const source = card.draftKey ?? draftKey;
  const { name, image, description, enabled } = card;
  const contents = description ? (image ? "Description et image" : "Description") : image ? "Image" : "Nom seul";
  return (
    <div>
      <div className="flex items-center gap-3 p-3 sm:px-4">
        <button type="button" aria-label={`Voir la fiche « ${name} »`} aria-expanded={expanded}
          className="group flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-md text-left hover:bg-muted"
          onClick={() => setExpanded(!expanded)}>
          <CardThumbnail card={card} draftKey={draftKey} />
          <span className="min-w-0 flex-1">
            <span className={cn("block text-sm font-semibold", expanded ? "wrap-anywhere" : "truncate")}>{name}</span>
            <span className="block truncate text-muted-foreground">
              {card.kind === "character" ? "Personnage" : "Style"} · {expanded || !description ? contents : description}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-90" />
        </button>
        <Switch aria-label={`Utiliser la fiche « ${name} »`} checked={enabled} disabled={busy}
          onCheckedChange={next => onCardChange(card, next)} />
      </div>
      {expanded && (
        <div className="mx-3 mb-3 space-y-2 rounded-lg bg-muted/60 p-3">
          {!description && !image && <p>Cette fiche contient uniquement le nom « <span className="wrap-anywhere">{name}</span> ».</p>}
          {description && <p className="whitespace-pre-wrap wrap-anywhere">{description}</p>}
          {image && (
            <Dialog>
              <DialogTrigger type="button" aria-label={`Agrandir l’image de « ${name} »`}
                className="block w-full cursor-zoom-in">
                <SavedImage draftKey={source} file={image} alt={name} className="h-40 w-full object-contain" />
              </DialogTrigger>
              <MessageImagePreview source={{ kind: "saved", draftKey: source, file: image }} title={name} />
            </Dialog>
          )}
        </div>
      )}
    </div>
  );
}
