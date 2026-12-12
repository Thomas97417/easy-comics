import { useState } from "react";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicPage } from "@/lib/comic/model";
import { ComicSurface } from "../comic-surface";
import { IconButton } from "../studio-controls";

export function Review({
  pages,
  apply,
  close,
  changed,
}: {
  pages: ComicPage[];
  apply: () => void;
  close: () => void;
  changed: boolean;
}) {
  const [index, setIndex] = useState(0);
  const page = pages[index] ?? pages[0];
  return (
    <section
      aria-label="Aperçu de la proposition"
      className="studio-workspace absolute inset-0 z-10 flex min-h-0 flex-col"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background p-3">
        <span className="text-xs font-semibold">Aperçu IA · {page.name}</span>
        <div className="flex gap-2">
          <Button className="cursor-pointer rounded-lg" variant="outline" onClick={close}>
            Fermer
          </Button>
          <Button className="cursor-pointer rounded-lg" onClick={apply}>
            <Check />
            Appliquer
          </Button>
        </div>
        {changed && (
          <p className="w-full text-[11px] leading-4 text-muted-foreground" role="status">
            Projet modifié ou rouvert. Vérifiez le résultat sur votre version actuelle.
          </p>
        )}
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center p-5">
        <ComicSurface
          key={page.id}
          page={page}
          className="studio-paper max-h-full max-w-full object-contain"
          label={"Proposition · " + page.name}
        />
      </div>
      {pages.length > 1 && (
        <div className="mx-auto mb-4 flex items-center gap-3 rounded-xl border bg-background p-1 text-xs shadow-sm">
          <IconButton label="Planche précédente" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            <ChevronLeft />
          </IconButton>
          <span>
            {index + 1} / {pages.length}
          </span>
          <IconButton
            label="Planche suivante"
            disabled={index >= pages.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight />
          </IconButton>
        </div>
      )}
    </section>
  );
}
