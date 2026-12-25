import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { ComicPage, LayerEdit, LayerUpdate } from "@/lib/comic/model";

type PageSettings = Pick<ComicPage, "width" | "height" | "margin" | "gapAfter">;
type Preview = { edits?: LayerEdit[]; page?: Partial<PageSettings> } | null;

const SetPreview = createContext<(preview: Preview) => void>(() => {});
export const LayerPreview = createContext<LayerEdit[] | undefined>(undefined);
export const PagePreview = createContext<Partial<PageSettings> | undefined>(undefined);

// Les valeurs intermédiaires ne déclenchent ni sauvegarde ni entrée dans l’historique.
export function NumberPreviewProvider({ children }: { children: ReactNode }) {
  const [preview, setPreview] = useState<Preview>(null);
  return (
    <SetPreview value={setPreview}>
      <LayerPreview value={preview?.edits}>
        <PagePreview value={preview?.page}>
          {children}
        </PagePreview>
      </LayerPreview>
    </SetPreview>
  );
}

export function useLayerNumber(id: string, onChange: (patch: LayerUpdate) => void) {
  return useTransformNumber((patch) => [{ id, patch }], onChange);
}

export function useLayerPreview(id: string) {
  const preview = useContext(SetPreview);
  return useCallback((patch: LayerUpdate | null) => {
    preview(patch ? { edits: [{ id, patch }] } : null);
  }, [id, preview]);
}

export function useTransformNumber(
  toEdits: (patch: LayerUpdate) => LayerEdit[],
  onChange: (patch: LayerUpdate) => void,
) {
  const preview = useContext(SetPreview);
  return (patch: (value: number) => LayerUpdate) => ({
    onPreview: (value: number | null) => preview(value === null ? null : { edits: toEdits(patch(value)) }),
    onCommit: (value: number) => onChange(patch(value)),
  });
}

export function usePagePreview() {
  const preview = useContext(SetPreview);
  return (key: keyof PageSettings) => (value: number | null) =>
    preview(value === null ? null : { page: { [key]: value } });
}
