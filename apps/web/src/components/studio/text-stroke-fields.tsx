import { Checkbox } from "@/components/ui/checkbox";
import type { LayerUpdate, TextLayer, TextStroke } from "@/lib/comic/model";
import { ColorField, NumberField } from "./inspector-fields";
import { useLayerNumber } from "./number-preview";

const defaultStroke: TextStroke = { enabled: false, color: "#ffffff", width: 3 };

export function TextStrokeFields({ layer, onChange }: {
  layer: TextLayer;
  onChange: (patch: LayerUpdate) => void;
}) {
  const stroke = layer.textStroke ?? defaultStroke;
  const number = useLayerNumber(layer.id, onChange);

  function changeStroke<K extends keyof TextStroke>(key: K, value: TextStroke[K]) {
    if (stroke[key] !== value) onChange({ textStroke: { ...stroke, [key]: value } });
  }

  return (
    <div className="space-y-1.5">
      <label className="flex min-h-7 items-center gap-2 text-[11px] font-medium text-muted-foreground">
        <Checkbox
          aria-label="Contour des lettres"
          className="rounded-sm"
          checked={stroke.enabled}
          onCheckedChange={(enabled) => changeStroke("enabled", enabled)}
          disabled={layer.locked}
        />
        Contour des lettres
      </label>
      {stroke.enabled && (
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">Couleur</p>
            <ColorField
              label="Couleur du contour des lettres"
              value={stroke.color}
              onCommit={(color) => changeStroke("color", color)}
              disabled={layer.locked}
            />
          </div>
          <div className="space-y-1">
            <p className="text-[11px] font-medium text-muted-foreground">Épaisseur</p>
            <NumberField
              label="Épaisseur du contour des lettres"
              suffix="px"
              min={1}
              max={100}
              value={stroke.width}
              {...number((width) => ({ textStroke: { ...stroke, width } }))}
              disabled={layer.locked}
            />
          </div>
        </div>
      )}
    </div>
  );
}
