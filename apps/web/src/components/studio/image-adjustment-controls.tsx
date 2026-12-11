import { Check, Crop, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { scaleImage } from "@/lib/comic/image-placement";
import type { ImageLayer, ImagePlacement, LayerUpdate } from "@/lib/comic/model";
import { NumberField } from "./inspector-fields";
import { IconButton } from "./studio-controls";

type Props = {
  layer: ImageLayer;
  adjusting: boolean;
  placement?: ImagePlacement;
  onToggle: () => void;
  onChange: (patch: LayerUpdate) => void;
};

export function ImageAdjustmentControls({ layer, adjusting, placement, onToggle, onChange }: Props) {
  const label = adjusting ? "Terminer le réglage de l’image" : "Ajuster l’image";
  return (
    <div role="group" aria-label="Cadrage de l’image" className="flex shrink-0 items-center gap-1">
      {adjusting && (
        <>
          <div className="w-24">
            <NumberField
              label="Largeur de l’image"
              prefix="L"
              suffix="px"
              min={1}
              value={placement ? Math.max(1, Math.round(placement.width)) : 0}
              disabled={!placement}
              onCommit={(width) => {
                if (!placement) return;
                const resized = scaleImage(placement, width / placement.width);
                if (resized !== placement) onChange({ imagePlacement: resized });
              }}
            />
          </div>
          <IconButton
            label="Réinitialiser le cadrage"
            className="size-8"
            disabled={!layer.imagePlacement}
            onClick={() => onChange({ imagePlacement: undefined })}
          >
            <RotateCcw className="size-3.5" />
          </IconButton>
        </>
      )}
      <Button
        type="button"
        variant={adjusting ? "default" : "outline"}
        size="sm"
        aria-label={label}
        title={label}
        className="h-8 cursor-pointer rounded-[7px] px-2.5"
        onClick={onToggle}
      >
        {adjusting ? <Check /> : <Crop />}
        {adjusting ? <span className="hidden min-[480px]:inline">Terminer</span> : <span>{label}</span>}
      </Button>
    </div>
  );
}
