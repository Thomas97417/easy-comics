import { Check, Crop, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { scaleImage } from "@/lib/comic/image-placement";
import type { ImageLayer, ImagePlacement, LayerUpdate } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { NumberField } from "./inspector-fields";
import { useLayerNumber } from "./number-preview";
import { IconButton } from "./studio-controls";

type Props = {
  layer: ImageLayer;
  adjusting: boolean;
  placement?: ImagePlacement;
  onToggle: () => void;
  onChange: (patch: LayerUpdate) => void;
};

export function ImageAdjustmentControls({ layer, adjusting, placement, onToggle, onChange }: Props) {
  const number = useLayerNumber(layer.id, onChange);
  return (
    <div role="group" aria-label="Cadrage de l’image" className="flex shrink-0 items-center gap-1">
      {adjusting && (
        <>
          <div className="w-24 @max-[344px]:w-18">
            <NumberField
              label="Largeur de l’image"
              prefix="L"
              suffix="px"
              min={1}
              value={placement ? Math.max(1, Math.round(placement.width)) : 0}
              disabled={!placement}
              {...number((width) => {
                if (!placement) return {};
                const resized = scaleImage(placement, width / placement.width);
                return resized === placement ? {} : { imagePlacement: resized };
              })}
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
      <ImageAdjustmentButton
        adjusting={adjusting}
        compact
        className={adjusting ? undefined : "@min-[480px]:w-32"}
        onToggle={onToggle}
      />
    </div>
  );
}

type ButtonProps = Pick<Props, "adjusting" | "onToggle"> & {
  className?: string;
  compact?: boolean;
  disabled?: boolean;
};

export function ImageAdjustmentButton({
  adjusting,
  onToggle,
  className,
  compact,
  disabled,
}: ButtonProps) {
  const label = adjusting ? "Terminer le réglage de l’image" : "Ajuster l’image";
  return (
    <Button
      type="button"
      variant={adjusting ? "default" : "outline"}
      size="sm"
      aria-label={label}
      title={label}
      className={cn("h-8 cursor-pointer rounded-[7px] px-2.5", compact && "@max-[480px]:size-8", className)}
      disabled={disabled}
      onClick={onToggle}
    >
      {adjusting ? <Check /> : <Crop />}
      <span className={compact ? "hidden @min-[480px]:inline" : undefined}>
        {adjusting ? "Terminer" : label}
      </span>
    </Button>
  );
}
