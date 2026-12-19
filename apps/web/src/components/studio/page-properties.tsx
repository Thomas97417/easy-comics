import { FileText } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { pageFormats } from "@/lib/comic/model";
import { ChoiceField, ColorField, NumberField, TextField } from "./inspector-fields";
import { usePagePreview } from "./number-preview";
import { SequenceControls } from "./sequence-controls";
import { PageMarginField } from "./page-margin-field";

const formats = pageFormats.map(({ name }) => ({ value: name, name }));

export function PageProperties({ editor, compact = false }: { editor: ComicEditor; compact?: boolean }) {
  const { page, updatePage } = editor;
  const preview = usePagePreview();
  const vertical = editor.comic.webtoon;
  const dimensionsProtected = editor.isPageProtected(page.id);
  const selectedFormat = pageFormats.find(
    ({ width, height }) => width === page.width && height === page.height,
  );
  return (
    <>
      {!compact && <div className="border-b px-4 pb-4">
        <div className="flex items-center gap-2.5 rounded-[9px] border bg-muted/55 px-2.5 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-background text-primary">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <TextField
              className="h-6 bg-transparent px-1.5 font-semibold"
              label={vertical ? "Nom de la séquence" : "Nom de la page"}
              value={page.name}
              onCommit={(name) => {
                if (name.trim() && name.trim() !== page.name) updatePage({ name: name.trim() });
              }}
            />
            <p className="pl-1.5 text-[11px] leading-none text-muted-foreground">{vertical ? "Séquence · Webtoon" : "Page"}</p>
          </div>
        </div>
      </div>}
      <section className={compact ? "space-y-3 border-b px-4 pb-4" : "space-y-3.5 border-b px-4 py-4"}>
        {!compact && <h3 className="text-[13px] font-semibold">{vertical ? "Dimensions de la séquence" : "Format de la page"}</h3>}
        {!vertical && <ChoiceField
          label="Format de la page"
          value={selectedFormat?.name ?? ""}
          options={formats}
          disabled={dimensionsProtected}
          onSelect={(name) => {
            const format = pageFormats.find((option) => option.name === name);
            if (format && format !== selectedFormat)
              updatePage({ width: format.width, height: format.height });
          }}
        />}
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">{vertical ? "Largeur du chapitre" : "Largeur"}</p>
            <NumberField
              label={vertical ? "Largeur du chapitre" : "Largeur de la page"}
              suffix="px"
              value={page.width}
              min={200}
              max={4000}
              disabled={vertical || dimensionsProtected}
              onPreview={preview("width")}
              onCommit={(width) => {
                if (page.width !== width) updatePage({ width });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">Hauteur</p>
            <NumberField
              label={vertical ? "Hauteur de la séquence" : "Hauteur de la page"}
              suffix="px"
              value={page.height}
              min={vertical ? 1 : 200}
              max={4000}
              disabled={dimensionsProtected}
              onPreview={preview("height")}
              onCommit={(height) => {
                if (page.height !== height) updatePage({ height });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">Couleur du papier</p>
            <ColorField
              label="Couleur du papier"
              value={page.background}
              onCommit={(background) => {
                if (page.background !== background) updatePage({ background });
              }}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-muted-foreground">{vertical ? "Marge de séquence" : "Marge de page"}</p>
            <PageMarginField page={page} vertical={!!vertical} onChange={(margin) => updatePage({ margin })} />
          </div>
        </div>
      </section>
      {vertical && <SequenceControls editor={editor} compact={compact} />}
    </>
  );
}
