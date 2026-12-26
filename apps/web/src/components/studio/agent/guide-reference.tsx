import { ArrowUpRight, ChevronRight, Globe2 } from "lucide-react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { useDraftValue } from "@/hooks/use-draft-value";
import { useStory } from "../script/story-studio";
import type { ReferencePreview } from "./reference-preview";
import { ReferenceSection } from "./reference-section";

export function GuideReference({ preview }: { preview: ReferencePreview }) {
  const { openSection, guideDraft } = useStory();
  const draft = useDraftValue(guideDraft);
  const { guide, onCardChange, busy } = preview;
  if (!guide) return null;
  const link = draft ? "Reprendre dans Série" : "Modifier dans Série";
  return (
    <ReferenceSection icon={Globe2} title={storyGuideName} action="Joindre Histoire et univers à cette conversation"
      detail="Texte entier · Version enregistrée" enabled={guide.enabled} disabled={busy || draft?.saving}
      onChange={enabled => onCardChange(guide, enabled)}>
      {draft && <p className="mb-2 font-medium">
        {draft.saving ? "Enregistrement en cours…" : "Brouillon en cours · Seul le texte enregistré peut être joint."}
      </p>}
      <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
        <details className="group min-w-0 open:w-full">
          <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium hover:underline [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-3.5 group-open:rotate-90" />
            {guide.enabled ? "Voir le texte joint" : "Voir le texte enregistré"}
          </summary>
          <p className="studio-scroll-area mt-2 max-h-52 overflow-y-auto rounded-lg bg-muted/60 p-3 whitespace-pre-wrap wrap-anywhere">
            {guide.description}
          </p>
        </details>
        <button type="button" className="inline-flex items-center gap-1 font-medium text-muted-foreground hover:text-primary hover:underline"
          aria-label={link + " · " + storyGuideName} onClick={() => openSection("story")}>{link} <ArrowUpRight className="size-3.5" /></button>
      </div>
    </ReferenceSection>
  );
}
