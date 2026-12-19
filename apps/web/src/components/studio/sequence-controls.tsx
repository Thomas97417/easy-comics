import { useState } from "react";
import { maxSequenceHeight, maxWebtoonGap } from "@my-better-t-app/backend/comic-file";
import { sequenceRhythms } from "@my-better-t-app/backend/page-settings";
import { Check, ChevronDown, ImageIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { coverPage } from "@/lib/comic/webtoon";
import { ComicSurface } from "./comic-surface";
import { NumberField } from "./inspector-fields";
import { usePagePreview } from "./number-preview";

export function SequenceControls({ editor, compact }: { editor: ComicEditor; compact?: boolean }) {
  const { page, updatePage } = editor;
  const preview = usePagePreview();
  const gap = page.gapAfter ?? 0;
  const disabled = editor.isPageProtected(page.id);
  const title = "Couverture du chapitre";
  return (
    <>
      <section className="space-y-3 border-b px-4 py-4">
        <h3 className="text-[13px] font-semibold">Espace après la séquence</h3>
        <div className="grid grid-cols-3 gap-1">
          {sequenceRhythms.map(([label, value]) => (
            <Button key={label} size="sm" className="rounded-md px-1 text-xs" variant={gap === value ? "default" : "outline"}
              title={value + " px"} aria-pressed={gap === value} disabled={disabled}
              onClick={() => updatePage({ gapAfter: value })}>{label}</Button>
          ))}
        </div>
        <NumberField label="Espace après la séquence" min={0} max={maxWebtoonGap} value={gap} suffix="px"
          disabled={disabled} onPreview={preview("gapAfter")} onCommit={(gapAfter) => updatePage({ gapAfter })} />
      </section>
      {compact ? (
        <details className="group space-y-3 px-4 py-3">
          <summary className="flex cursor-pointer items-center justify-between text-[13px] font-semibold">
            {title}<ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
          </summary>
          <CoverControls editor={editor} />
        </details>
      ) : (
        <section className="space-y-3 border-b px-4 py-4">
          <h3 className="text-[13px] font-semibold">{title}</h3>
          <CoverControls editor={editor} />
        </section>
      )}
    </>
  );
}

function CoverControls({ editor }: { editor: ComicEditor }) {
  const { comic, page, updatePage } = editor;
  const [offset, setOffset] = useState<number | null>(null);
  const cover = comic.pages.find((p) => p.id === comic.coverPageId) ?? comic.pages[0];
  const crop = coverPage(offset === null ? comic : {
    ...comic,
    pages: comic.pages.map((item) => item === cover ? { ...item, coverOffset: offset } : item),
  });
  return (
    <>
      <div className="flex items-center gap-3">
        <ComicSurface page={crop} previewWidth={150} className="w-14 rounded border" />
        <span className="truncate text-xs text-muted-foreground">{cover.name}</span>
      </div>
      {cover.id === page.id ? (
        <div className="space-y-2 text-xs">
          <span className="flex items-center gap-1"><Check className="size-4" /> Séquence choisie</span>
          {page.height < crop.height && (
            <span className="block text-muted-foreground">Le cadre peut inclure le début des séquences suivantes.</span>
          )}
          {page.height > crop.height && <NumberField label="Décalage vertical de la couverture" prefix="Y" suffix="px"
            value={Math.min(page.coverOffset ?? 0, page.height - crop.height)} min={0} max={page.height - crop.height}
            onPreview={setOffset} onCommit={(coverOffset) => updatePage({ coverOffset })} />}
        </div>
      ) : (
        <Button className="w-full text-xs" variant="outline" onClick={editor.setCover}><ImageIcon /> Utiliser cette séquence</Button>
      )}
    </>
  );
}

export function InsertSpace({ editor }: { editor: ComicEditor }) {
  const [distance, setDistance] = useState(160);
  const { page, layer } = editor;
  if (!layer || layer.locked || editor.isPageProtected(page.id)) return null;
  const max = maxSequenceHeight - page.height;
  return (
    <section className="space-y-2 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Espace avant ce calque</h3>
      <div className="flex gap-2">
        <NumberField label="Distance à insérer" suffix="px" min={1} max={Math.max(1, max)}
          value={Math.min(distance, max)} disabled={!max} onCommit={setDistance} />
        <Button size="sm" variant="outline" disabled={!max} onClick={() => editor.insertSpace(Math.min(distance, max))}>Insérer</Button>
      </div>
      <p className="text-[11px] text-muted-foreground">{max ? "Décale ce calque et les suivants vers le bas, sauf les calques verrouillés." : "Hauteur maximale atteinte. Ajoutez une séquence."}</p>
    </section>
  );
}
