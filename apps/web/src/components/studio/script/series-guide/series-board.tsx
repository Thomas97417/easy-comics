import { Link, useLocation } from "@tanstack/react-router";
import { ArrowUpRight, ChevronRight, Globe2, PanelLeftClose, Waypoints } from "lucide-react";
import { useState, type ReactNode } from "react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { buttonVariants } from "@/components/ui/button";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import { useStudioAgent } from "../../agent/studio-agent";
import { IconButton } from "../../studio-controls";
import { useStory } from "../story-studio";
import { GuideEditor } from "./guide-editor";

export function SeriesBoard({ children }: { children: ReactNode }) {
  const { references, focusGuide, guideDraft, show, series } = useStory();
  const preview = useDraftValue(references);
  const draft = useDraftValue(guideDraft);
  const { isAuthenticated, isLoading } = useStudioAgent();
  const retour = useLocation({ select: location => location.href });
  // Sur petit écran, ouvrir le texte à la demande pour laisser toute la largeur aux cartes.
  const [expanded, setExpanded] = useState<boolean | undefined>(focusGuide || undefined);
  const open = expanded ?? (isAuthenticated ? undefined : false);
  const guide = preview?.guide;
  const status = !isAuthenticated ? "Connexion requise pour enregistrer le texte" :
    draft ? "Modifications en cours" : !guide ? "Le cadre, les règles du monde et le ton" :
    guide.enabled ? "Texte entier joint à l’IA" : "Non joint à l’IA";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <button type="button" aria-label="Ouvrir Histoire et univers"
        className={cn("flex items-center gap-3 border-b bg-card px-4 py-2.5 text-left hover:bg-accent/50",
          open ? "hidden" : open === undefined && "lg:hidden")}
        onClick={() => setExpanded(true)}>
        <Globe2 aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <strong className="block text-[13px]">{storyGuideName}</strong>
          <span className="block text-[11px] leading-4 text-muted-foreground">{status}</span>
        </span>
        <span className="flex items-center gap-1 font-medium text-primary">
          {!isAuthenticated ? "Ouvrir" : guide || draft ? "Modifier" : "Écrire"} <ChevronRight className="size-3.5" />
        </span>
      </button>
      <div className="flex min-h-0 flex-1">
        <section aria-label={storyGuideName}
          className={cn("studio-scroll-area flex min-h-0 w-full flex-col gap-3 overflow-y-auto overscroll-contain bg-card px-4 pb-4 lg:w-76 lg:shrink-0 lg:border-r xl:w-84",
            open === false ? "hidden" : open === undefined && "max-lg:hidden")}>
          <div className="-mx-4 flex h-11 shrink-0 items-center gap-2 border-b px-4">
            <Globe2 className="size-5 text-primary" aria-hidden="true" />
            <h3 className="flex-1 text-sm font-semibold">{storyGuideName}</h3>
            <IconButton label="Replier Histoire et univers" onClick={() => setExpanded(false)}>
              <PanelLeftClose />
            </IconButton>
          </div>
          {!isLoading && !isAuthenticated ? <>
            <p className="text-muted-foreground">Connectez-vous pour enregistrer les règles de votre univers et les partager avec l’IA.</p>
            <Link to="/sign-in" search={{ retour }} className={buttonVariants()}>Se connecter à Trame</Link>
          </> : !preview || series.loading ? <p role="status">Chargement du texte…</p> :
            series.seriesId !== preview.series?.id ? <p role="alert">La série a changé. Rouvrez la trame pour vérifier le projet.</p> :
              <GuideEditor preview={preview} focus={!!expanded} />}
          <button type="button" onClick={() => setExpanded(false)}
            className="mt-auto rounded-md border py-2 font-medium hover:bg-muted lg:hidden">Revenir aux cartes</button>
        </section>
        <div className={cn("flex min-w-0 flex-1 flex-col", open && "max-lg:hidden")}>
          <div className="flex h-11 shrink-0 items-center gap-2 border-b bg-card px-3 sm:px-4">
            <Waypoints aria-hidden="true" className="size-5 shrink-0 text-primary" />
            <h3 className="shrink-0 text-sm font-semibold">Intrigue de la série</h3>
            <span className="min-w-0 truncate text-muted-foreground max-sm:hidden">Organisez les événements par chapitre.</span>
            {preview && <button type="button" onClick={() => show("references")}
              className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline">
              {preview.plan.parts.some(part => part.id === "series") ? "Extrait joint à l’IA" :
                preview.plan.enabled ? "Aucun extrait joint" : "Extraits désactivés"} <ArrowUpRight className="size-3.5" />
            </button>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
