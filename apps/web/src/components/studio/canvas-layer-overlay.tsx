import { useEffect, useMemo, useState, type RefObject } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { groupCanvasLayers } from "@/lib/comic/layer-index";
import type { Layer, LayerEntry } from "@/lib/comic/model";
import { isFrame } from "@/lib/comic/panels/contents";
import { panelMasks } from "@/lib/comic/panels/picking";
import { panelContents } from "@/lib/comic/panels/selection";
import { selectionFrame } from "@/lib/comic/selection-transform";
import { Selection } from "./selection";
import { CanvasSelection } from "./panel-selection/canvas-selection";
import { LayerTargets, type TargetProps } from "./panel-selection/layer-targets";
import { PanelFocus } from "./panel-selection/focus";
import { PanelPicker, type PickRequest } from "./panel-selection/picker";
import { PanelToolbar } from "./panel-selection/toolbar";

type OverlayProps = Omit<TargetProps, "editor" | "masks" | "onPick" | "onHover" | "fixedFrames"> & {
  editor: ComicEditor;
  viewport: RefObject<HTMLDivElement | null>;
  entries: LayerEntry[];
  selected: Layer[];
  primaryId?: string;
  dragging: boolean;
  onProperties: () => void;
  onDim: (ids?: Set<string>) => void;
};

export function CanvasLayerOverlay({
  editor,
  viewport,
  entries,
  selected,
  primaryId,
  dragging,
  onProperties,
  onDim,
  ...targets
}: OverlayProps) {
  const { layers, scale, imageAdjustment, startGesture, onSelect, onEditImage, onImport } = targets;
  const masks = useMemo(() => panelMasks(entries, layers, scale), [entries, layers, scale]);
  const fixedFrames = useMemo(() => {
    const ids = new Set<string>();
    for (const layer of layers) {
      const mask = masks.get(layer.id);
      if (mask && (layer.locked || targets.protectedLayerIds.has(layer.id))) ids.add(mask.parent.frame.id);
    }
    return ids;
  }, [masks, layers, targets.protectedLayerIds]);
  const [picker, setPicker] = useState<PickRequest>();
  const [hover, setHover] = useState<string>();
  const [preview, setPreview] = useState<string>();
  const active = layers.find((item) => item.id === primaryId);
  const parent = active && masks.get(active.id)?.parent.frame;
  const frame = parent ?? (isFrame(active) ? active : undefined);
  const members = useMemo(() => (frame ? panelContents(layers, masks, frame) : []), [layers, masks, frame]);
  const selectedLayer = selected.find((item) => item.id === primaryId);
  const current =
    selectedLayer && fixedFrames.has(selectedLayer.id) ? { ...selectedLayer, locked: true } : selectedLayer;
  const choosing = picker && picker.frameId === frame?.id;
  const highlight = layers.find((item) => item.id === (preview ?? hover) && !item.hidden);
  const groupPreview = useMemo(() => {
    if (!hover || editor.layerIndex.byId.get(hover)?.entry.kind !== "group") return;
    return selectionFrame(groupCanvasLayers(editor.layerIndex, hover));
  }, [editor.layerIndex, hover]);
  const bounds = editor.selectionFrame;
  const outline = bounds && selectionFrame(selected);
  const transformable = editor.canTransformSelection && !targets.selection.some((item) => fixedFrames.has(item.id));

  useEffect(() => () => onDim(), [frame?.id, onDim]);

  function onPreview(id?: string) {
    setPreview(id);
    onDim(id ? new Set(members.filter((item) => item.id !== id).map((item) => item.id)) : undefined);
  }
  function dismiss() {
    setPicker(undefined);
    onPreview();
  }
  function choose(id: string) {
    dismiss();
    onSelect(id);
  }

  return (
    <>
      <LayerTargets {...targets} editor={editor} masks={masks} fixedFrames={fixedFrames} onPick={setPicker} onHover={setHover} />
      <PanelFocus
        parent={parent ?? (choosing ? frame : undefined)}
        current={current}
        preview={dragging ? undefined : highlight}
        groupPreview={dragging || preview ? undefined : groupPreview}
        previewClip={highlight && masks.get(highlight.id)?.clips.at(-1)}
        scale={scale}
      />
      <div className={parent ? "studio-child-selection" : frame ? "studio-frame-selection" : undefined}>
        {bounds && outline ? (
          <Selection
            layer={outline}
            scale={scale}
            resizeLabel="Redimensionner la sélection"
            rotateLabel="Faire pivoter la sélection"
            onResize={transformable ? (event, handle) =>
              startGesture(event, targets.selection[0], { kind: "resize-selection", bounds, handle }, targets.selection)
              : undefined}
            onRotate={transformable ? (event) =>
              startGesture(event, targets.selection[0], { kind: "rotate-selection", bounds }, targets.selection)
              : undefined}
          />
        ) : selected.map((layer) =>
          layer.id === primaryId && current ? (
            <CanvasSelection
              key={layer.id}
              layer={current}
              scale={scale}
              single={targets.selection.length === 1}
              imageAdjustment={imageAdjustment}
              startGesture={startGesture}
            />
          ) : (
            <Selection key={layer.id} layer={layer} scale={scale} />
          ),
        )}
      </div>
      {frame && !frame.hidden && (
        <PanelToolbar
          key={frame.id}
          editor={editor}
          frame={frame}
          members={members}
          viewport={viewport}
          scale={scale}
          adjusting={!!imageAdjustment}
          dragging={dragging || !!choosing}
          onSelect={choose}
          onPreview={onPreview}
          onImport={onImport}
          onEditImage={onEditImage}
          onProperties={onProperties}
        />
      )}
      {frame && choosing && (
        <PanelPicker
          frame={frame}
          editor={editor}
          members={members.filter((item) => picker.ids.includes(item.id))}
          point={picker.point}
          onSelect={choose}
          onPreview={onPreview}
          dismiss={dismiss}
        />
      )}
    </>
  );
}
