import { useMemo, useState } from "react";
import { useImagePlacement } from "../use-image-placement";
import { transformChild } from "@/lib/comic/panels/transform";
import { newPanel, type LayerEntry } from "@/lib/comic/model";
import { cutPolygons, cuts, rectangle, shapes, validPolygon, type Cut } from "@/lib/comic/panels/geometry";
import { ComicSurface } from "../comic-surface";
import type { DesignerProps } from "./creation-dialog";
import { Control, Designer, tileClass } from "./designer-controls";
import { pointList, ShapeEditor } from "./shape-editor";

export function PanelDesigner({ tool, editor, close }: DesignerProps & { tool: "cut" | "shape" | "newShape" }) {
  const cutting = tool === "cut";
  const creating = tool === "newShape";
  const [blank] = useState(() => newPanel(editor.page));
  const frame = creating ? blank : (editor.frame ?? blank);
  const [points, setPoints] = useState(frame.polygon ?? rectangle);
  const [cut, setCut] = useState<Cut>({ ...cuts[0], gap: Math.min(16, Math.round(frame.width * 0.04)) });
  const placement = useImagePlacement(cutting && frame.kind === "image" ? frame : undefined);
  const loading = cutting && frame.kind === "image" && !placement;
  const parts = cutting ? cutPolygons(frame, cut) : [];
  const valid = cutting ? parts.length === 2 : validPolygon(points);
  const ratio = frame.width / frame.height;
  const group = creating ? undefined : editor.panel?.group;
  const preview = useMemo(() => {
    const base = {
      ...frame,
      hidden: false,
      polygon: undefined,
      x: 0,
      y: 0,
      rotation: 0,
      flipX: false,
      flipY: false,
      border: 0,
      radius: 0,
    };
    const local = (entry: LayerEntry): LayerEntry =>
      entry.kind === "group"
        ? { ...entry, layers: entry.layers.map(local) }
        : { ...entry, ...transformChild(entry, frame, base) };
    return {
      ...editor.page,
      width: frame.width,
      height: frame.height,
      layers: [base, ...(group?.layers.slice(1).map(local) ?? [])],
    };
  }, [editor.page, group, frame]);

  function apply() {
    if (!valid || loading) return;
    if (cutting) {
      editor.cutPanel(cut, placement);
    } else {
      const polygon = points === rectangle ? undefined : points;
      if (creating) editor.appendLayers([{ ...blank, polygon }]);
      else editor.updateLayer(frame.id, { polygon });
    }
    close(true);
  }

  return (
    <Designer
      title={cutting ? "Découper la case" : creating ? "Créer une case" : "Forme de la case"}
      hint={
        cutting
          ? "Choisissez une coupe ou tracez un trait sur la case. Déplacez les deux points pour l’ajuster."
          : "Déplacez les points. Utilisez + pour en ajouter et touchez deux fois un point pour le retirer."
      }
      action={loading ? "Chargement de l’image…" : cutting ? "Découper" : creating ? "Ajouter la case" : "Appliquer"}
      disabled={!valid || loading || (!creating && !editor.canEditFrame)}
      apply={apply}
    >
      <div className="studio-workspace grid h-[min(34dvh,17rem)] place-items-center rounded-xl border p-6">
        <div
          className="relative shadow-sm"
          style={{
            width: `min(100%, calc((min(34dvh, 17rem) - 3.2rem) * ${ratio}))`,
            aspectRatio: ratio,
          }}
        >
          {(cutting ? parts : [points]).map((part, i) => (
            <div
              key={i}
              className="absolute inset-0"
              style={{ clipPath: `polygon(${part.map((p) => p.x * 100 + "% " + p.y * 100 + "%").join(",")})` }}
            >
              <ComicSurface
                page={preview}
                previewWidth={Math.max(1, Math.round(Math.min(920, 600 * ratio)))}
                className="size-full"
              />
            </div>
          ))}
          <ShapeEditor
            cut={cutting ? cut : undefined}
            setCut={setCut}
            points={points}
            parts={parts}
            setPoints={setPoints}
            remove={(index) => {
              if (points.length > 3) setPoints(points.filter((_, i) => i !== index));
            }}
          />
        </div>
      </div>
      {!valid && (
        <p role="alert" className="text-destructive">
          {cutting
            ? "Déplacez le trait ou réduisez l’espace pour former deux cases."
            : "Écartez les points et évitez de croiser les côtés."}
        </p>
      )}
      {cutting ? (
        <>
          <div className="grid grid-cols-4 gap-2">
            {cuts.map(({ name, from, to }) => (
              <button
                type="button"
                className={tileClass}
                key={name}
                onClick={() => setCut({ from, to, gap: cut.gap })}
                aria-pressed={from === cut.from && to === cut.to}
              >
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="h-7 w-10 rounded-[2px] bg-foreground"
                >
                  <polyline points={pointList([from, to])} strokeWidth="10" className="stroke-background" />
                </svg>
                <span className="text-center text-[10px] leading-tight">{name}</span>
              </button>
            ))}
          </div>
          <Control
            label="Espace entre les cases"
            value={cut.gap}
            unit=" px"
            max={Math.max(16, Math.min(120, Math.floor(Math.min(frame.width, frame.height) / 2)))}
            set={(gap) => setCut({ ...cut, gap })}
          />
        </>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {shapes.map(({ name, points: preset }) => (
            <button
              type="button"
              className={tileClass}
              key={name}
              onClick={() => setPoints(preset)}
              aria-pressed={points === preset}
            >
              <svg viewBox="-4 -4 108 108" preserveAspectRatio="none" className="h-7 w-10">
                <polygon points={pointList(preset)} className="fill-foreground" />
              </svg>
              {name}
            </button>
          ))}
        </div>
      )}
    </Designer>
  );
}
