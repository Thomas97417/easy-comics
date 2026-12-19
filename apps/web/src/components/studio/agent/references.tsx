import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Palette, Plus, ScrollText, UserRound } from "lucide-react";
import { maxVisualCards, storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { IconButton } from "../studio-controls";
import { ReferenceForm } from "./reference-form";
import { ReferenceItem } from "./reference-item";
import type { Card, Conversation } from "./types";

type Props = {
  id: string;
  draftKey: string;
  series?: Conversation["series"];
  cards: Card[];
  onCardChange?: (card: Card, enabled: boolean) => void;
  selection?: Blob | string;
  memory: ReactNode;
  close: () => void;
};

const groups = [
  { kind: "story", title: storyGuideName, add: "Ajouter la fiche Histoire et univers", hint: "Fil conducteur et règles du monde", icon: ScrollText },
  { kind: "character", title: "Personnages", add: "Ajouter un personnage", hint: "Visage, tenue, signes distinctifs…", icon: UserRound },
  { kind: "style", title: "Styles", add: "Ajouter un style", hint: "Trait, couleurs, ambiance…", icon: Palette },
] as const;

export function References({ id, draftKey, series, cards, onCardChange, memory, selection, close }: Props) {
  const [editing, setEditing] = useState<{ kind: Card["kind"]; card?: Card }>();
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = `${id}-title`;
  const visualCount = cards.filter((card) => card.kind !== "story").length;
  const activeVisuals = cards.filter((card) => card.kind !== "story" && card.enabled).length;
  const full = visualCount >= maxVisualCards;
  const editorTitle = editing?.kind === "story" ? storyGuideName : editing?.card ? "Modifier la fiche" : "Nouvelle fiche";

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [editing]);

  function back() {
    if (editing) setEditing(undefined);
    else close();
  }

  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className="flex min-h-0 flex-1 flex-col text-xs leading-4"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
        event.stopPropagation();
        back();
      }}
    >
      <header className="flex shrink-0 items-center gap-2 border-b bg-card px-3 py-2">
        <IconButton label={editing ? "Retour aux références" : "Retour à la conversation"} onClick={back}>
          <ArrowLeft aria-hidden="true" />
        </IconButton>
        <h2 id={titleId} ref={heading} tabIndex={-1} className="comic-type section-title text-lg outline-none">
          {editing ? editorTitle : "Références"}
        </h2>
      </header>
      {editing ? (
        <ReferenceForm
          initial={editing.card}
          initialKind={editing.kind}
          draftKey={draftKey}
          series={series}
          selection={selection}
          back={back}
        />
      ) : (
        <div className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
          {memory}
          <h3 className="mt-5 text-sm font-semibold">{series ? "Fiches de la série" : "Fiches du projet"}</h3>
          <p className="mt-1 text-xs leading-4 wrap-anywhere text-pretty text-muted-foreground">
            {series ? <>Tous les chapitres de <strong className="font-medium text-foreground">« {series.title} »</strong> partagent ces fiches. </> : null}
            Choisissez les fiches à envoyer dans cette conversation.
          </p>
          {activeVisuals > maxVisualCards && (
            <p role="alert" className="mt-2 text-xs text-primary">
              Pour envoyer un message, gardez au maximum huit fiches de personnages et de styles actives.
            </p>
          )}
          <div className="mt-2 divide-y">
            {groups.map(({ kind, title, add, hint, icon: Icon }) => {
              const items = cards.filter((card) => card.kind === kind);
              const story = kind === "story";
              return (
                <section key={kind} aria-label={title} className="py-2">
                  {(!story || !items.length) && (
                    <button
                      type="button" aria-label={add} title={add} disabled={!story && full}
                      onClick={() => setEditing({ kind })}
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
                  )}
                  {!!items.length && (
                    <ul className="mt-1 space-y-1">
                      {items.map((card) => (
                        <ReferenceItem key={card._id} card={card} draftKey={draftKey} seriesId={series?.id} icon={Icon}
                          onCardChange={onCardChange} edit={() => setEditing({ kind, card })} />
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 border-t pt-3 text-[11px] text-muted-foreground">
            <span>Personnages et styles</span>
            <span className="rounded-md bg-muted px-1.5 py-0.5 font-medium tabular-nums">
              {visualCount > maxVisualCards ? `${activeVisuals} actives sur ${visualCount}`
                : `${full ? "Limite atteinte · " : ""}${visualCount} / ${maxVisualCards}`}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
