import { useContext, type ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { rotatedBounds, unionBounds } from "@/lib/comic/geometry";
import { layoutLayers, panelFrame } from "@/lib/comic/layer-stack";
import { layerTypeLabel, type Geometry } from "@/lib/comic/model";
import { measurementLabel } from "../canvas-measurement";
import { LayerLockButton } from "../layer-lock-button";
import { LayerPreview, PagePreview } from "../number-preview";
import { PropertyName } from "./property-name";
import { SelectionPreview } from "./selection-preview";

type Props = { editor: ComicEditor };

function SelectionDetails({ editor }: Props) {
  const { layer, group, page, selectedEntries, selectedLayers } = editor;
  const layerPreview = useContext(LayerPreview);
  const pagePreview = useContext(PagePreview);
  let detail: ReactNode;
  let size: Pick<Geometry, "width" | "height"> | undefined;
  if (layer) {
    const type = layerTypeLabel(layer);
    if (type.toLocaleLowerCase("fr") !== layer.name.toLocaleLowerCase("fr")) detail = type;
    const preview = layerPreview?.find(({ id }) => id === layer.id)?.patch;
    size = { width: preview?.width ?? layer.width, height: preview?.height ?? layer.height };
  } else if (selectedEntries.length) {
    if (group) {
      const count = selectedLayers.length;
      detail = <><CompactCount count={count} /> {count === 1 ? "calque" : "calques"}</>;
    }
    size = panelFrame(group) ?? editor.selectionFrame;
    if (!size && selectedLayers.length) size = unionBounds(layoutLayers(selectedEntries).map(rotatedBounds));
  } else {
    if (editor.comic.webtoon) detail = "Webtoon";
    size = { width: pagePreview?.width ?? page.width, height: pagePreview?.height ?? page.height };
  }
  return (
    <p className="flex flex-wrap items-baseline gap-x-4 overflow-hidden text-xs leading-[18px] font-normal tracking-normal text-muted-foreground">
      {detail && <span>{detail}</span>}
      {size && (
        <span className="relative whitespace-nowrap tabular-nums not-first:before:absolute not-first:before:-left-2.5 not-first:before:content-['·']">
          {measurementLabel(size.width)} × {measurementLabel(size.height)} px
        </span>
      )}
    </p>
  );
}

export function PropertiesHeader({ editor }: Props) {
  const { layer, group, page, selectedLayers } = editor;
  const entry = group ?? layer;
  const multiple = !entry && selectedLayers.length > 0;
  const pageType = editor.comic.webtoon ? "sequence" : "page";
  const inherited = !!entry && editor.layerIndex.inheritedLocks.has(entry.id);
  const locked = inherited || !!entry?.locked;

  function rename(name: string) {
    if (group) editor.renameGroup(group.id, name);
    else if (layer) editor.updateLayer(layer.id, { name });
    else editor.updatePage({ name });
  }

  return (
    <div className="flex items-center gap-3.5 border-b p-4 @max-[17rem]/inspector:gap-2 @max-[17rem]/inspector:p-3 @max-[17rem]/inspector:[&>:first-child]:size-10">
      <SelectionPreview subject={panelFrame(group) ?? entry ?? (multiple ? "selection" : pageType)} />
      <div className="min-w-0 flex-1 text-base font-semibold tracking-tight">
        {multiple ? (
          <p><CompactCount count={selectedLayers.length} /> calques sélectionnés</p>
        ) : (
          <PropertyName
            target={group ? "group" : layer ? "layer" : pageType}
            name={entry?.name ?? page.name}
            locked={locked}
            onRename={rename}
          />
        )}
        <SelectionDetails editor={editor} />
      </div>
      {entry && (
        <LayerLockButton
          large
          name={entry.name}
          locked={locked}
          inherited={inherited}
          onToggle={() => editor.setEntriesLocked(new Set([entry.id]), !entry.locked)}
        />
      )}
    </div>
  );
}
