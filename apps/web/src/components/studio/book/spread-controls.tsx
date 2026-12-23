import { ChevronLeft, ChevronRight, ImagePlus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { readingPosition } from "@/lib/comic/reader";
import { rightToLeft } from "@/lib/comic/spreads";
import { IconButton } from "../studio-controls";
import type { CanvasSpread } from "./spread-canvas";

type Props = {
  editor: ComicEditor;
  spread?: CanvasSpread;
  selectPage: (id: string) => void;
};

export function SpreadControls({ editor, spread, selectPage }: Props) {
  const { comic, page } = editor;
  const { pages } = comic;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const pair = readingPosition("spread", pages.indexOf(page), pages.length, comic.firstPageAlone);
  const rtl = rightToLeft(comic);
  const alone = pair.first === 0 && comic.firstPageAlone;
  function arrow(left: boolean) {
    const back = left !== rtl;
    const target = back ? pair.previous : pair.next;
    return (
      <IconButton label={back ? "Double page précédente" : "Double page suivante"} className="size-7"
        disabled={target === null} onClick={() => { if (target !== null) selectPage(pages[target].id); }}>
        {left ? <ChevronLeft /> : <ChevronRight />}
      </IconButton>
    );
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-2 px-2 pb-1 text-[11px]">
      <div className="flex items-center gap-1 rounded-lg border bg-background/90 p-0.5">
        {arrow(true)}
        <span className="font-medium tabular-nums">{pair.label} / {pages.length}</span>
        {arrow(false)}
      </div>
      {spread ? (
        <>
          <input ref={input} hidden type="file" accept="image/*" aria-label="Fichier panoramique" onChange={async event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (!file) return;
            setBusy(true);
            try { await editor.importPanorama(file); } finally { setBusy(false); }
          }} />
          <Button size="sm" variant="outline" className="h-8 cursor-pointer rounded-lg"
            title="Répartir une image sur les deux pages dans deux calques modifiables"
            disabled={busy || editor.isPageProtected(spread.left.id) || editor.isPageProtected(spread.right.id)}
            onClick={() => input.current?.click()}><ImagePlus /> Importer un panorama</Button>
        </>
      ) : (
        <>
          <span className="text-muted-foreground">{alone ? "Première page seule" : "Page seule"}</span>
          {pair.next === null && <Button size="sm" variant="outline" className="rounded-md" onClick={() => editor.addPage()}>
            Ajouter la page suivante
          </Button>}
        </>
      )}
    </div>
  );
}
