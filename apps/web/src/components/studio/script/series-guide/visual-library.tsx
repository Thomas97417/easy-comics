import { useState } from "react";
import { LockKeyhole, Plus } from "lucide-react";
import { maxVisualCards } from "@my-better-t-app/backend/agent/cards";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { ReferencePreview } from "../../agent/reference-preview";
import type { Card } from "../../agent/types";
import type { VisualSection } from "./visual-cards";
import { VisualForm } from "./visual-form";
import { VisualItem } from "./visual-item";

export function VisualLibrary({ section, preview }: { section: VisualSection; preview: ReferencePreview }) {
  const { draftKey, series, cards, selection } = preview;
  const [editing, setEditing] = useState<{ card?: Card }>();
  const items = cards.filter(card => card.kind === section.kind);
  const full = cards.length >= maxVisualCards;
  const close = () => setEditing(undefined);
  return (
    <>
      <p className="text-pretty text-muted-foreground">{section.hint}</p>
      <Button type="button" className="w-full cursor-pointer rounded-md" disabled={full}
        onClick={() => setEditing({})}>
        <Plus /> {section.add}
      </Button>
      <p className="-mt-1 flex items-center justify-between gap-1 text-[11px] text-muted-foreground">
        <span>Personnages et styles</span>
        <span className="font-medium tabular-nums">{full && "Limite atteinte · "}{cards.length} / {maxVisualCards}</span>
      </p>
      {items.length ? (
        <ul className="space-y-2">
          {items.map(card => <VisualItem key={card._id} card={card} draftKey={draftKey}
            seriesId={series?.id} edit={() => setEditing({ card })} />)}
        </ul>
      ) : (
        <div className="grid flex-1 place-content-center justify-items-center gap-2 rounded-lg border border-dashed p-5 text-center text-muted-foreground">
          <section.Icon aria-hidden="true" className="size-7" />
          <p className="font-medium">{section.empty}</p>
          {!full && <p>Ajoutez une description ou une image pour guider les illustrations.</p>}
        </div>
      )}
      <p className="mt-auto flex items-center gap-1 pt-1 text-[11px] text-muted-foreground">
        <LockKeyhole className="size-3" />{series ? "Privé · Tous les chapitres" : "Privé · Ce projet"}
      </p>
      {editing && (
        <Dialog open disablePointerDismissal onOpenChange={open => { if (!open) close(); }}>
          <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-lg">
            <DialogTitle className="truncate border-b px-4 py-3 pr-10 font-semibold">
              {editing.card ? "Modifier " + editing.card.name : section.add}
            </DialogTitle>
            <VisualForm initial={editing.card} kind={section.kind} draftKey={draftKey}
              series={series} selection={selection} back={close} />
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
