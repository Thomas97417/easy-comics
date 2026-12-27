import { Link, useLocation } from "@tanstack/react-router";
import { ArrowUpRight, Globe2, PanelLeftClose, Sparkles } from "lucide-react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { buttonVariants } from "@/components/ui/button";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import type { ReferencePreview } from "../../agent/reference-preview";
import { useStudioAgent } from "../../agent/studio-agent";
import type { Card } from "../../agent/types";
import { IconButton } from "../../studio-controls";
import { useStory } from "../story-studio";
import { GuideEditor } from "./guide-editor";
import { visualSections } from "./visual-cards";
import { VisualLibrary } from "./visual-library";

const sections = [{ kind: "story", title: "Univers", Icon: Globe2 }, ...visualSections] as const;

function SharingStatus({ section, preview }: { section: Card["kind"]; preview: ReferencePreview }) {
  const { openReferences } = useStory();
  const { guide, cards, activeCards, title } = preview;
  const total = cards.filter(card => card.kind === section).length;
  const count = activeCards.filter(card => card.kind === section).length;
  const text = section === "story" ? !guide ? "Une fois enregistré, le texte entier sera joint par défaut." :
    guide.enabled ? "Texte enregistré joint en entier" : "Texte non joint" :
    !total ? "Les nouvelles fiches seront jointes par défaut." :
      count === 1 ? "1 fiche jointe sur " + total : count + " fiches jointes sur " + total;
  return (
    <div className="space-y-1.5 border-t pt-3">
      <p className="text-pretty text-muted-foreground wrap-anywhere" aria-live="polite">
        {text}{(section === "story" ? guide : total > 0) && <> dans « {title} ».</>}
      </p>
      <button type="button" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
        onClick={() => openReferences(section)}>
        <Sparkles className="size-3.5" /> Voir les références IA <ArrowUpRight className="size-3.5" />
      </button>
    </div>
  );
}

export function SeriesLibrary({ section, preview }: {
  section: Card["kind"] | "closed";
  preview: ReferencePreview | null;
}) {
  const { openSection, seriesSection, series, guideDraft } = useStory();
  const { isAuthenticated, isLoading } = useStudioAgent();
  const draft = useDraftValue(guideDraft);
  const retour = useLocation({ select: location => location.href });
  const visual = visualSections.find(item => item.kind === section);
  const open = section !== "closed";
  const title = visual?.title ?? storyGuideName;
  return (
    <div className={cn("flex flex-col bg-card", open ?
      "min-h-0 flex-1 @min-[1024px]/script:w-72 @min-[1024px]/script:flex-none @min-[1024px]/script:border-r @min-[1280px]/script:w-80" : "shrink-0 border-b @min-[1024px]/script:w-22 @min-[1024px]/script:border-r @min-[1024px]/script:border-b-0")}>
      <div role="group" aria-label="Repères de la série"
        className={cn("flex shrink-0 items-center gap-1 p-1.5", open ? "border-b" : "@min-[1024px]/script:flex-col")}>
        {sections.map(({ kind, title, Icon }) => {
          const count = kind === "story" ? undefined : preview?.cards.filter(card => card.kind === kind).length;
          return (
            <button type="button" key={kind} aria-label={"Ouvrir " + (kind === "story" ? storyGuideName : title)}
              aria-pressed={section === kind} onClick={() => openSection(kind)}
              className={cn("flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-md px-1 py-1.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground",
                open ? "flex-col" : "@max-[640px]/script:flex-col @min-[1024px]/script:w-full @min-[1024px]/script:flex-col @min-[1024px]/script:py-3 @min-[1024px]/script:text-[10px]")}>
              <span className="relative flex items-center gap-1">
                <Icon aria-hidden="true" className="size-4" />
                {!!count && <span className="font-semibold tabular-nums">{count}</span>}
                {kind === "story" && draft && <span className="absolute -right-2 top-0 size-1.5 rounded-full bg-primary" />}
              </span>
              {title}
            </button>
          );
        })}
        {open && <IconButton label="Replier les repères" onClick={() => openSection("closed")}>
          <PanelLeftClose />
        </IconButton>}
      </div>
      {open && <section key={section} aria-label={title}
        className="studio-scroll-area flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
        <h3 className="text-sm font-semibold">{title}</h3>
        {!isLoading && !isAuthenticated ? <>
          <p className="text-muted-foreground">Connecte-toi pour enregistrer ton univers, tes personnages et tes styles.</p>
          <Link to="/sign-in" search={{ retour }} className={buttonVariants()}>Se connecter à Trame</Link>
        </> : !preview || series.loading ? <p role="status">Chargement des repères…</p> :
          series.seriesId !== preview.series?.id ? <p role="alert">La série a changé. Rouvre la trame pour vérifier le projet.</p> :
            <>
              {visual ? <VisualLibrary key={preview.series?.id ?? preview.draftKey} preview={preview} section={visual} /> :
                <GuideEditor preview={preview} focus={seriesSection === "story"} />}
              <SharingStatus section={section} preview={preview} />
            </>}
        <button type="button" onClick={() => openSection("closed")}
          className="mt-auto rounded-md border py-2 font-medium hover:bg-muted @min-[1024px]/script:hidden">Revenir aux cartes</button>
      </section>}
    </div>
  );
}
