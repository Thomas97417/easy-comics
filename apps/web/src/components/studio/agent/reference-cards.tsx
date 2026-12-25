import { useState } from "react";
import { Palette, Plus, UserRound } from "lucide-react";
import { maxVisualCards } from "@my-better-t-app/backend/agent/cards";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { GuideReference } from "./guide-reference";
import { ReferenceForm } from "./reference-form";
import { ReferenceItem } from "./reference-item";
import type { ReferencePreview } from "./reference-preview";
import type { Card } from "./types";

const menus = [
  { kind: "character", title: "Personnages", add: "Ajouter un personnage", hint: "Visage, tenue, signes distinctifs…", icon: UserRound },
  { kind: "style", title: "Styles", add: "Ajouter un style", hint: "Trait, couleurs, ambiance…", icon: Palette },
] as const;

export function ReferenceCards({ preview }: { preview: ReferencePreview }) {
  const { draftKey, series, cards, onCardChange, selection, busy } = preview;
  const [editing, setEditing] = useState<{ menu: (typeof menus)[number]; card?: Card }>();
  const visualCount = cards.length;
  const activeVisuals = preview.activeCards.length;
  const full = visualCount >= maxVisualCards;

  return (
    <section className="min-w-0">
      <h3 className="text-sm font-semibold">{series ? "Repères de la série" : "Repères du projet"}</h3>
      <p className="mt-1 mb-3 leading-4 wrap-anywhere text-pretty text-muted-foreground md:min-h-8">
        {series ? <>Tous les chapitres de <strong className="font-medium text-foreground">« {series.title} »</strong> partagent ces repères. </> :
          "Les modifications s’appliquent à tout le projet. "}
        Chaque élément activé accompagne tous les messages de cette conversation.
      </p>
      <GuideReference preview={preview} />
      {activeVisuals > maxVisualCards && (
        <p role="alert" className="mt-2 text-xs text-primary">
          Pour envoyer un message, gardez au maximum huit fiches de personnages et de styles actives.
        </p>
      )}
      <div className="mt-3 divide-y rounded-xl border bg-card px-3">
        {menus.map((menu) => {
          const { kind, title, add, hint, icon: Icon } = menu;
          const items = cards.filter((card) => card.kind === kind);
          return (
            <section key={kind} aria-label={title} className="py-2">
              <button
                type="button" aria-label={add} title={add} disabled={full}
                onClick={() => setEditing({ menu })}
                className="group flex w-full items-center gap-3 rounded-lg py-1.5 text-left enabled:hover:text-primary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-card text-muted-foreground group-enabled:group-hover:text-primary">
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">{title}</span>
                  {!items.length && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
                </span>
                <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted group-enabled:group-hover:bg-accent group-enabled:group-hover:text-primary group-disabled:opacity-40">
                  <Plus aria-hidden="true" className="size-4" />
                </span>
              </button>
              {!!items.length && (
                <ul className="mt-1 space-y-1">
                  {items.map((card) => (
                    <ReferenceItem key={card._id} card={card} draftKey={draftKey} seriesId={series?.id} icon={Icon}
                      onCardChange={busy ? undefined : onCardChange} edit={() => setEditing({ menu, card })} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 pt-3 text-[11px] text-muted-foreground">
        <span>Personnages et styles · Fiches créées</span>
        <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium tabular-nums">
          {visualCount > maxVisualCards ? `${activeVisuals} actives sur ${visualCount}`
            : `${full ? "Limite atteinte · " : ""}${visualCount} / ${maxVisualCards}`}
        </span>
      </div>
      {editing && (
        <Dialog open disablePointerDismissal onOpenChange={open => { if (!open) setEditing(undefined); }}>
          <DialogContent className="flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-xl p-0 sm:max-w-lg">
            <DialogTitle className="border-b px-4 py-3 pr-10 font-semibold">{editing.menu.title}</DialogTitle>
            <ReferenceForm initial={editing.card} kind={editing.menu.kind} draftKey={draftKey}
              series={series} selection={selection} back={() => setEditing(undefined)} />
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
