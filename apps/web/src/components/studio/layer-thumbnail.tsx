import { MessageSquareText } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { imageFilter } from "@/lib/comic/image-adjustments";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { LayerIcons } from "./studio-controls";

export function LayerThumbnail({ layer, className }: { layer: Layer; className?: string }) {
  const url = useObjectUrl(layer.kind === "image" ? layer.source : undefined);
  const Icon = layer.kind === "text" && layer.sound ? MessageSquareText : LayerIcons[layer.kind];
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center overflow-hidden rounded-md border border-border/80 bg-muted text-muted-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {url ? (
        <img alt="" src={url} loading="lazy" decoding="async" draggable={false} className="size-full object-cover"
          style={layer.kind === "image" && layer.adjustments
            ? { filter: imageFilter(layer.adjustments, 24 / Math.max(layer.width, layer.height)) } : undefined} />
      ) : (
        <Icon className="size-3.5" />
      )}
    </span>
  );
}
