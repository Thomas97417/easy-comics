import { ArrowUpRight } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { maxVisualCards } from "@my-better-t-app/backend/agent/cards";
import { visualSections } from "../script/series-guide/visual-cards";
import { useStory } from "../script/story-studio";
import { GuideReference } from "./guide-reference";
import { ReferenceItem } from "./reference-item";
import type { ReferencePreview } from "./reference-preview";

export function ReferenceCards({ preview }: { preview: ReferencePreview }) {
  const { series, cards, activeCards } = preview;
  const { openSection, seriesSection } = useStory();
  const target = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    target.current?.focus({ preventScroll: true });
    target.current?.scrollIntoView?.({ block: "nearest" });
  }, [seriesSection]);
  return (
    <section className="min-w-0">
      <h3 className="text-sm font-semibold">{series ? "Repères de la série" : "Repères du projet"}</h3>
      <p className="mt-1 mb-3 leading-4 wrap-anywhere text-pretty text-muted-foreground md:min-h-8">
        {series ? <>Tous les chapitres de <strong className="font-medium text-foreground">« {series.title} »</strong> partagent ces repères. </> :
          "Créez vos fiches dans Série. "}
        Chaque élément activé accompagne tous les messages de cette conversation.
      </p>
      <section tabIndex={-1} ref={seriesSection === "story" ? target : undefined} className="scroll-my-3 outline-none">
        <GuideReference preview={preview} />
      </section>
      {activeCards.length > maxVisualCards && (
        <p role="alert" className="mt-2 text-xs text-primary">
          Pour envoyer un message, gardez au maximum huit fiches de personnages et de styles actives.
        </p>
      )}
      {visualSections.map(({ kind, title, Icon, empty }) => {
        const items = cards.filter(card => card.kind === kind);
        const active = items.filter(card => card.enabled).length;
        return (
          <section key={kind} aria-label={title} ref={seriesSection === kind ? target : undefined} tabIndex={-1}
            className="mt-3 scroll-my-3 overflow-hidden rounded-xl border bg-card outline-none">
            <div className="flex flex-wrap items-center justify-between gap-2 p-3">
              <h4 className="flex items-center gap-2 text-[13px] font-semibold">
                <Icon aria-hidden="true" className="size-4" /> {title}
                {!!items.length && <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  {active} / {items.length}
                </span>}
              </h4>
              <button type="button" aria-label={"Ouvrir dans Série · " + title}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                onClick={() => openSection(kind)}>Ouvrir dans Série <ArrowUpRight className="size-3.5" /></button>
            </div>
            {items.length ? (
              <ul className="divide-y border-t">
                {items.map(card => <ReferenceItem key={card._id} card={card} preview={preview} />)}
              </ul>
            ) : <p className="px-3 pb-3 text-muted-foreground">{empty} dans {series ? "cette série" : "ce projet"}.</p>}
          </section>
        );
      })}
      {!!cards.length && <p className="mt-3 text-pretty text-muted-foreground">
        Ouvrez une fiche pour voir son contenu. Les fiches jointes guident aussi les illustrations.
      </p>}
    </section>
  );
}
