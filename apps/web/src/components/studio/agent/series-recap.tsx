import { ChevronRight, Library } from "lucide-react";
import { comicChapters } from "@/lib/comic/format";
import { ReferenceSection } from "./reference-section";
import type { ReferencePreview } from "./reference-preview";

export function SeriesRecap({ recap, busy }: { recap: NonNullable<ReferencePreview["recap"]>; busy?: boolean }) {
  const { previous, enabled, available, onChange } = recap;
  return (
    <ReferenceSection icon={Library} title="Récapitulatif de la série" action="Joindre le récapitulatif de la série"
      detail={enabled ? "Résumés des chapitres précédents" : "Pour ce message uniquement"}
      enabled={enabled} disabled={!available || busy} onChange={onChange}>
      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1 font-medium hover:underline [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 group-open:rotate-90" />
          {comicChapters(previous.episodes.length)}{previous.image && " · Dernière image"}
        </summary>
        {previous.episodes.map(episode => (
          <div key={episode.chapter} className="mt-3 wrap-anywhere">
            <strong>Ch. {episode.chapter} · {episode.title}</strong>
            <p className="mt-1 whitespace-pre-line">{episode.description}</p>
          </div>
        ))}
        {previous.image && <img loading="lazy" src={previous.image} alt="Fin du chapitre précédent" className="mt-2 max-h-52 max-w-full rounded-md" />}
      </details>
      {!available && <p className="mt-1 text-muted-foreground">Retirez une pièce jointe pour inclure la dernière image.</p>}
    </ReferenceSection>
  );
}
