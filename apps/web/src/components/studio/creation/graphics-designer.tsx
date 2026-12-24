import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import type { ComicFont } from "@/lib/comic/fonts";
import { defaultSoundCategory } from "@/lib/comic/graphics/sound-catalog";
import { motion, newEffect, newSound, type SoundLayer } from "@/lib/comic/graphics/styles";
import { rotatedBounds } from "@/lib/comic/geometry";
import type { ComicPage, EffectLayer, LayerEntry } from "@/lib/comic/model";
import type { panelTarget } from "@/lib/comic/panels/contents";
import { ComicSurface } from "../comic-surface";
import type { DesignerProps } from "./creation-dialog";
import { Designer } from "./designer-controls";
import { EffectControls } from "./effect-controls";
import { SoundControls } from "./sound-controls";

type Graphic = EffectLayer | SoundLayer;

function previewPage(page: ComicPage, layer: Graphic, panel: ReturnType<typeof panelTarget>, edit: boolean) {
  const box = rotatedBounds(panel?.frame ?? layer);
  function offset(entry: LayerEntry): LayerEntry {
    if (entry.kind === "group") return { ...entry, layers: entry.layers.map(offset) };
    const item = entry.id === layer.id ? layer : entry;
    return { ...item, hidden: item.id === layer.id ? false : item.hidden, x: item.x - box.x, y: item.y - box.y };
  }
  const contents = panel?.group?.layers ?? (panel ? [panel.frame] : []);
  const layers: LayerEntry[] = panel
    ? [
        {
          kind: "group",
          panel: true,
          id: "preview",
          name: "",
          locked: false,
          layers: [...contents.map(offset), ...(!edit ? [offset(layer)] : [])],
        },
      ]
    : [offset(layer)];
  return { ...page, width: box.width, height: box.height, layers };
}

export function GraphicsDesigner({
  tool,
  editor,
  close,
}: DesignerProps & {
  tool: "sound" | "effect" | "editSound" | "editEffect";
}) {
  const { page, layer, frame, panel } = editor;
  const edit = tool === "editSound" || tool === "editEffect";
  const sound = tool === "sound" || tool === "editSound";
  const target = (edit || editor.canEditFrame) && !frame?.hidden ? frame : undefined;
  const defaultCategory = defaultSoundCategory(editor.comic.webtoon);
  const defaultPreset = defaultCategory.examples[0].preset;
  const [inside, setInside] = useState(!!target);
  const [draft, change] = useState<Graphic>(() => {
    if (edit && layer?.kind === "effect") return layer;
    if (edit && layer?.kind === "text" && layer.sound) return { ...layer, sound: layer.sound };
    return sound ? newSound(page, defaultPreset, target) : newEffect(page, motion[0], target);
  });
  const [previewFont, setPreviewFont] = useState<ComicFont | null>(null);
  const artwork = draft.kind === "text" && previewFont ? { ...draft, font: previewFont } : draft;
  const preview = previewPage(page, artwork, inside ? panel : undefined, edit);
  const ratio = preview.width / preview.height;
  function apply() {
    const next =
      draft.kind === "effect" ? draft : { ...draft, text: draft.text.trim(), name: draft.text.trim().slice(0, 60) };
    if (edit && next.kind === "effect") {
      const { effect, name, opacity } = next;
      editor.updateLayer(next.id, { effect, name, opacity });
    } else if (edit && next.kind === "text") {
      const { text, sound, textStroke, color, font, name } = next;
      editor.updateLayer(next.id, { text, sound, textStroke, color, font, name });
    } else if (inside && target) editor.addToPanel(target.id, [next]);
    else editor.appendLayers([next]);
    close(true);
  }
  return (
    <Designer
      title={sound ? "Onomatopées" : "Effets et trames"}
      hint={
        sound
          ? "Choisissez un exemple ou écrivez votre son. Le texte s’ajuste au cadre."
          : "Choisissez un motif, puis ajustez son intensité."
      }
      action={edit ? "Appliquer" : inside ? "Ajouter dans la case" : "Ajouter à la page"}
      disabled={draft.kind === "text" && !draft.text.trim()}
      apply={apply}
    >
      <div className="studio-workspace sticky -top-5 z-10 grid h-[min(22dvh,10rem)] place-items-center overflow-hidden rounded-xl border p-2">
        <ComicSurface
          page={preview}
          previewWidth={Math.max(1, Math.round(Math.min(960, 540 * ratio)))}
          className="absolute size-[90%] bg-transparent! object-contain"
        />
      </div>
      {!edit && target && (
        <label className="flex items-center gap-2 font-medium">
          <Checkbox
            checked={inside}
            onCheckedChange={(value) => {
              setInside(value);
              const nextFrame = value ? target : undefined;
              if (draft.kind === "effect") {
                const next = newEffect(page, motion[0], nextFrame);
                change({ ...next, name: draft.name, opacity: draft.opacity, effect: draft.effect });
              } else {
                const { width, height, x, y, rotation, fontSize } = newSound(page, defaultPreset, nextFrame);
                change({ ...draft, width, height, x, y, rotation, fontSize });
              }
            }}
          />
          Limiter à la case sélectionnée
        </label>
      )}
      {draft.kind === "text" ? (
        <SoundControls
          layer={draft}
          change={change}
          edit={edit}
          defaultCategory={defaultCategory}
          onPreviewFont={setPreviewFont}
        />
      ) : (
        <EffectControls layer={draft} change={change} />
      )}
    </Designer>
  );
}
