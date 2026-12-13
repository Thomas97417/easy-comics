import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleAlert, Eye, X } from "lucide-react";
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
      <header className="shrink-0 border-b bg-background">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Eye aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <div className="min-w-0">
              <h2 className="text-[13px] leading-5 font-semibold">Aperçu de la proposition</h2>
              <p className="truncate text-[11px] leading-4 text-muted-foreground" title={page.name}>
                {page.name}
              </p>
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button className="cursor-pointer rounded-md px-3" onClick={apply}>
              <Check aria-hidden="true" /> Appliquer
            </Button>
            <IconButton label="Fermer l’aperçu" onClick={close}>
              <X aria-hidden="true" />
            </IconButton>
          </div>
        </div>
        {changed && (
          <p
            className="flex gap-2 border-t bg-muted/55 px-4 py-2 text-xs leading-5 text-muted-foreground"
            role="status"
          >
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            Projet modifié ou rouvert. Vérifiez le résultat sur votre version actuelle.
          </p>
        )}
      </header>
      <div className="flex min-h-0 flex-1 items-center justify-center p-4 sm:p-5">
        <ComicSurface
          key={page.id}
          page={page}
          className="studio-paper h-auto max-h-full w-auto max-w-full object-contain"
          label={"Proposition · " + page.name}
        />
      </div>
      {pages.length > 1 && (
        <nav
          aria-label="Planches de la proposition"
          className="flex shrink-0 items-center justify-center gap-3 border-t bg-background px-4 py-1.5"
        >
          <IconButton label="Planche précédente" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            <ChevronLeft aria-hidden="true" />
          </IconButton>
          <span className="min-w-24 text-center text-xs text-muted-foreground tabular-nums">
            Planche {index + 1} sur {pages.length}
          </span>
          <IconButton
            label="Planche suivante"
            disabled={index >= pages.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            <ChevronRight aria-hidden="true" />
          </IconButton>
        </nav>
      )}
    </section>
  );
}
