import { BookOpen, ChevronRight } from "lucide-react";
import { maxNarrativePreviews } from "@my-better-t-app/backend/agent/narrative";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { comicPages } from "@/lib/comic/format";
import type { ReferencePreview } from "./reference-preview";
import { ReferenceSection } from "./reference-section";
import { NarrativePages } from "./narrative-pages";

function memoryContents({ story }: ReferencePreview) {
  const images = Math.min(maxNarrativePreviews, story.filter(entry => entry.illustrated).length);
  return "Textes et résumés" + (images > 1 ? ` · Jusqu’à ${images} aperçus` : images ? " · 1 aperçu" : "");
}

function memoryScope({ story, wholeChapter }: ReferencePreview) {
  if (!wholeChapter) return "Jusqu’à la page active";
  const end = story.at(-1)?.number;
  return end ? "Tout le chapitre · Fin du récit p. " + end : "Tout le chapitre";
}

export function NarrativeMemory({ preview }: { preview: ReferencePreview }) {
  const { story, includeMemory, onMemoryChange, busy } = preview;
  const count = comicPages(story.length);
  return (
    <ReferenceSection icon={BookOpen} title="Mémoire narrative" action="Inclure la mémoire narrative dans cette conversation"
      detail={story.length ? [count, memoryContents(preview), memoryScope(preview)].join(" · ") : "Aucune page à inclure"}
      enabled={includeMemory} included={includeMemory && story.length > 0} disabled={busy} onChange={onMemoryChange}>
      {story.length ? (
        <DialogTrigger type="button" aria-label={"Consulter le récit · " + count + " · " + memoryScope(preview)}
          className="inline-flex cursor-pointer items-center gap-1 font-medium hover:underline">
          <ChevronRight aria-hidden="true" className="size-3.5" /> Consulter le récit
        </DialogTrigger>
      ) : (
        <p className="text-pretty text-muted-foreground">Ajoute du texte ou un dessin à la planche pour commencer le récit.</p>
      )}
    </ReferenceSection>
  );
}

// La fenêtre reste ouverte quand son interrupteur déplace la ligne d’une liste à l’autre.
export function MemoryDialog({ preview }: { preview: ReferencePreview }) {
  const { story, memory, request, includeMemory, onMemoryChange, busy } = preview;
  return (
    <DialogContent className="flex max-h-[min(90dvh,46rem)] flex-col gap-0 overflow-hidden rounded-xl border p-0 shadow-xl ring-0 sm:max-w-2xl">
      <header className="flex shrink-0 items-center gap-3 border-b py-4 pr-11 pl-4 sm:pl-6">
        <span className="hidden size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground sm:grid">
          <BookOpen aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0">
          <DialogTitle className="comic-type text-lg">Mémoire narrative</DialogTitle>
          <DialogDescription className="mt-1 text-pretty">
            {comicPages(story.length)} · {memoryScope(preview)}
          </DialogDescription>
        </div>
      </header>
      <NarrativePages story={story} request={includeMemory ? request : undefined} memory={memory} />
      <footer className="flex shrink-0 items-center justify-between gap-3 border-t bg-muted/30 px-4 py-3 sm:px-6">
        <label className="flex cursor-pointer items-center gap-2.5">
          <Switch checked={includeMemory} disabled={busy} onCheckedChange={onMemoryChange} aria-label="Inclure dans cette conversation" />
          <span className="font-medium">
            Inclure dans cette conversation
            <span className="block text-[11px] font-normal text-muted-foreground">{memoryContents(preview)}</span>
          </span>
        </label>
        <DialogClose render={<Button type="button" variant="secondary" className="rounded-md" />}>Terminé</DialogClose>
      </footer>
    </DialogContent>
  );
}
