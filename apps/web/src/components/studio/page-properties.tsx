import { FileText } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { pageFormats } from "@/lib/comic/model";
import { ChoiceField, ColorField, NumberField, TextField } from "./inspector-fields";
import { PageMarginField } from "./page-margin-field";

const formats = pageFormats.map(({ name }) => ({ value: name, name }));

export function PageProperties({ editor }: { editor: ComicEditor }) {
  const { page, updatePage } = editor;
  const dimensionsProtected = editor.isPageProtected(page.id);
  const selectedFormat = pageFormats.find(
    ({ width, height }) => width === page.width && height === page.height,
  );
  return (
    <>
      <div className="border-b px-4 pb-4">
        <div className="flex items-center gap-2.5 rounded-[9px] border bg-muted/55 px-2.5 py-2">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg border bg-background text-primary">
            <FileText className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <TextField
              className="h-6 bg-transparent px-1.5 font-semibold"
              label="Nom de la page"
              value={page.name}
              onCommit={(name) => {
                if (name.trim() && name.trim() !== page.name) updatePage({ name: name.trim() });
              }}
            />
            <p className="pl-1.5 text-[11px] leading-none text-muted-foreground">Page</p>
          </div>
        </div>
      </div>
      <section className="space-y-3.5 border-b px-4 py-4">
        <h3 className="text-[13px] font-semibold">Format de la page</h3>
        <ChoiceField
          label="Format de la page"
          value={selectedFormat?.name ?? ""}
          options={formats}
          disabled={dimensionsProtected}
          onSelect={(name) => {
            const format = pageFormats.find((option) => option.name === name);
            if (format && format !== selectedFormat)
              updatePage({ width: format.width, height: format.height });
          }}
        />
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Largeur de la page"
            prefix="L"
            value={page.width}
            min={200}
            max={4000}
            disabled={dimensionsProtected}
            onCommit={(width) => {
              if (page.width !== width) updatePage({ width });
            }}
          />
          <NumberField
            label="Hauteur de la page"
            prefix="H"
            value={page.height}
            min={200}
            max={4000}
            disabled={dimensionsProtected}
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
      </section>
      <section className="space-y-2 border-b px-4 py-4">
        <h3 className="text-[13px] font-semibold">Marge de page</h3>
        <PageMarginField page={page} onChange={(margin) => updatePage({ margin })} />
      </section>
    </>
  );
}
