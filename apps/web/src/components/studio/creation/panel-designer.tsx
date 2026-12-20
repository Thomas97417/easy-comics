import { useState } from "react";
import { newPanel } from "@/lib/comic/model";
import { rectangle, shapes, validPolygon } from "@/lib/comic/panels/geometry";
import type { DesignerProps } from "./creation-dialog";
import { CutDesigner } from "./cut-designer";
import { Designer, tileClass } from "./designer-controls";
import { PanelPreview, pointList } from "./panel-preview";
import { ShapeEditor } from "./shape-editor";

export function PanelDesigner({ tool, editor, close }: DesignerProps & { tool: "cut" | "shape" | "newShape" }) {
  const creating = tool === "newShape";
  const [blank] = useState(() => newPanel(editor.page));
  const frame = creating ? blank : (editor.frame ?? blank);
  const [points, setPoints] = useState(frame.polygon ?? rectangle);
  if (tool === "cut") return <CutDesigner editor={editor} frame={frame} close={close} />;
  const valid = validPolygon(points);

  function apply() {
    if (!valid) return;
    const polygon = points === rectangle ? undefined : points;
    if (creating) editor.appendLayers([{ ...blank, polygon }]);
    else editor.updateLayer(frame.id, { polygon });
    close(true);
  }

  return (
    <Designer
      title={creating ? "Créer une case" : "Forme de la case"}
      hint="Déplacez les points. Utilisez + pour en ajouter et touchez deux fois un point pour le retirer."
      action={creating ? "Ajouter la case" : "Appliquer"}
      disabled={!valid || (!creating && !editor.canEditFrame)}
      apply={apply}
    >
      <PanelPreview editor={editor} frame={frame} parts={[points]}>
        <ShapeEditor points={points} setPoints={setPoints} />
      </PanelPreview>
      {!valid && (
        <p role="alert" className="text-destructive">
          Écartez les points et évitez de croiser les côtés.
        </p>
      )}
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
    </Designer>
  );
}
