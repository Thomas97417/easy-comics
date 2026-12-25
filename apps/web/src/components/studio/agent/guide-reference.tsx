import { ArrowUpRight, ChevronRight, Globe2 } from "lucide-react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { useDraftValue } from "@/hooks/use-draft-value";
import { useStory } from "../script/story-studio";
import type { ReferencePreview } from "./reference-preview";
import { ReferenceSection } from "./reference-section";

export function GuideReference({ preview }: { preview: ReferencePreview }) {
  const { openSection, guideDraft } = useStory();
  const editGuide = () => openSection("story");
  const draft = useDraftValue(guideDraft);
  const { guide, onCardChange, busy } = preview;
  const link = draft ? "Reprendre dans Série" : guide ? "Modifier dans Série" : "Écrire dans Série";
  const notice = draft?.saving ? "Enregistrement en cours…" : draft ? "Modifications non enregistrées" : undefined;

  if (!guide) return (
    <button type="button" onClick={editGuide} aria-label={link + " · " + storyGuideName}
      className="flex w-full items-center gap-2.5 rounded-xl border bg-card p-3 text-left hover:bg-accent/50">
      <Globe2 aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <span className="flex-1">
        <span className="block text-[13px] font-semibold">{storyGuideName}</span>
        <span className="block text-muted-foreground">{notice ?? "Le cadre, les règles du monde et le ton du récit"}</span>
        <span className="mt-1 inline-flex items-center gap-1 font-medium text-primary">{link} <ArrowUpRight className="size-3.5" /></span>
      </span>
    </button>
  );

  return (
    <ReferenceSection icon={Globe2} title={storyGuideName} action="Joindre Histoire et univers à cette conversation"
      detail={guide.enabled ? "Texte entier · À chaque message" : "Non joint à cette conversation"}
      enabled={guide.enabled} disabled={busy || draft?.saving} onChange={enabled => onCardChange(guide, enabled)}>
      <div className="space-y-2 border-t p-3">
        {notice && <p className="font-medium">{notice} · Seul le texte enregistré peut être joint.</p>}
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-primary [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 group-open:rotate-90" />
            {guide.enabled ? "Voir le texte joint" : "Voir le texte enregistré"}
          </summary>
          <p className="studio-scroll-area mt-2 max-h-52 overflow-y-auto rounded-lg bg-muted/60 p-3 whitespace-pre-wrap wrap-anywhere">
            {guide.description}
          </p>
        </details>
        <button type="button" className="inline-flex items-center gap-1 font-medium hover:text-primary hover:underline"
          aria-label={link + " · " + storyGuideName} onClick={editGuide}>{link} <ArrowUpRight className="size-3.5" /></button>
      </div>
    </ReferenceSection>
  );
}
