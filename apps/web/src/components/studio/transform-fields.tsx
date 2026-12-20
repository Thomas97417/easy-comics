import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  FlipHorizontal2,
  FlipVertical2,
  Link2,
  RotateCcw,
  RotateCw,
  Unlink2,
} from "lucide-react";
import type { ReactNode } from "react";
import { alignToPage, clamp, normalizeAngle } from "@/lib/comic/geometry";
import type { ComicPage, Geometry, Layer, LayerUpdate } from "@/lib/comic/model";
import { NumberField } from "./inspector-fields";
import { useLayerNumber } from "./number-preview";
import { IconButton } from "./studio-controls";

type Props = {
  layer: Layer;
  page: ComicPage;
  keepAspect: boolean;
  onToggleAspect: () => void;
  onChange: (patch: LayerUpdate) => void;
};

const buttonClass = "size-8 border border-border bg-background";
const alignments = [
  { axis: "x", value: 0, label: "Aligner à gauche", Icon: AlignStartVertical },
  { axis: "x", value: 0.5, label: "Centrer horizontalement", Icon: AlignCenterVertical },
  { axis: "x", value: 1, label: "Aligner à droite", Icon: AlignEndVertical },
  { axis: "y", value: 0, label: "Aligner en haut", Icon: AlignStartHorizontal },
  { axis: "y", value: 0.5, label: "Centrer verticalement", Icon: AlignCenterHorizontal },
  { axis: "y", value: 1, label: "Aligner en bas", Icon: AlignEndHorizontal },
] as const;

export function TransformFields(props: Omit<Props, "page">) {
  const { layer, onChange } = props;
  const number = useLayerNumber(layer.id, onChange);
  return (
    <GeometryFields {...props} number={number}>
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium text-muted-foreground">Symétrie</p>
        <div className="flex gap-1.5">
          <IconButton
            label="Retourner horizontalement"
            className={buttonClass}
            aria-pressed={layer.flipX}
            onClick={() => onChange({ flipX: !layer.flipX })}
            disabled={layer.locked}
          >
            <FlipHorizontal2 className="size-3.5" />
          </IconButton>
          <IconButton
            label="Retourner verticalement"
            className={buttonClass}
            aria-pressed={layer.flipY}
            onClick={() => onChange({ flipY: !layer.flipY })}
            disabled={layer.locked}
          >
            <FlipVertical2 className="size-3.5" />
          </IconButton>
        </div>
      </div>
    </GeometryFields>
  );
}

export function GeometryFields({
  layer,
  keepAspect,
  onToggleAspect,
  onChange,
  number,
  children,
}: {
  layer: Geometry & Pick<Layer, "locked">;
  children?: ReactNode;
  keepAspect: boolean;
  onToggleAspect?: () => void;
  onChange: (patch: LayerUpdate) => void;
  number: ReturnType<typeof useLayerNumber>;
}) {
  const disabled = layer.locked;
  const AspectIcon = keepAspect ? Link2 : Unlink2;

  function resize(axis: "width" | "height", value: number): LayerUpdate {
    const other = axis === "width" ? "height" : "width";
    if (!keepAspect || !onToggleAspect) return { [axis]: value };
    const scale = clamp(
      value / layer[axis],
      1 / Math.min(layer.width, layer.height),
      8000 / Math.max(layer.width, layer.height),
    );
    return {
      [axis]: Math.round(layer[axis] * scale),
      [other]: Math.round(layer[other] * scale),
    };
  }

  return (
    <section className="space-y-3.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Transformation</h3>
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Position</p>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Position X"
            prefix="X"
            value={layer.x}
            {...number((x) => ({ x }))}
            disabled={disabled}
          />
          <NumberField
            label="Position Y"
            prefix="Y"
            value={layer.y}
            {...number((y) => ({ y }))}
            disabled={disabled}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="flex h-4 items-center justify-between">
          <p className="text-[11px] font-medium text-muted-foreground">Dimensions</p>
          {onToggleAspect ? (
            <IconButton
              label="Conserver les proportions"
              className="size-6 [&_svg:not([class*='size-'])]:size-3.5"
              aria-pressed={keepAspect}
              onClick={onToggleAspect}
            >
              <AspectIcon />
            </IconButton>
          ) : (
            <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <Link2 className="size-3.5" /> Proportions fixes
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <NumberField
            label="Largeur"
            prefix="L"
            value={layer.width}
            min={1}
            max={8000}
            {...number((width) => resize("width", width))}
            disabled={disabled}
          />
          <NumberField
            label="Hauteur"
            prefix="H"
            value={layer.height}
            min={1}
            max={8000}
            {...number((height) => resize("height", height))}
            disabled={disabled}
          />
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-muted-foreground">Rotation</p>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] gap-1.5">
          <NumberField
            label="Rotation en degrés"
            value={layer.rotation}
            suffix="°"
            {...number((rotation) => ({ rotation: normalizeAngle(rotation) }))}
            disabled={disabled}
          />
          <IconButton
            label="Pivoter de 90° à gauche"
            className={buttonClass}
            onClick={() => onChange({ rotation: normalizeAngle(layer.rotation - 90) })}
            disabled={disabled}
          >
            <RotateCcw className="size-3.5" />
          </IconButton>
          <IconButton
            label="Pivoter de 90° à droite"
            className={buttonClass}
            onClick={() => onChange({ rotation: normalizeAngle(layer.rotation + 90) })}
            disabled={disabled}
          >
            <RotateCw className="size-3.5" />
          </IconButton>
        </div>
      </div>
      {children}
    </section>
  );
}

export function AlignmentFields({
  layer,
  page,
  onChange,
}: Pick<Props, "layer" | "page" | "onChange">) {
  return (
    <section className="space-y-2.5 border-b px-4 py-4">
      <h3 className="text-[13px] font-semibold">Alignement</h3>
      <div role="group" aria-label="Aligner sur la page" className="grid grid-cols-6 gap-1.5">
        {alignments.map(({ axis, label, value, Icon }) => (
          <IconButton
            key={label}
            label={label}
            className="h-8 w-full border border-border bg-background"
            disabled={layer.locked}
            onClick={() => onChange(alignToPage(layer, page, axis, value))}
          >
            <Icon className="size-3.5" />
          </IconButton>
        ))}
      </div>
    </section>
  );
}
