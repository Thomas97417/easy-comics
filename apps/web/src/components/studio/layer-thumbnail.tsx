import { useEffect, useState } from "react";
import type { Layer } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { LayerIcons } from "./studio-controls";

export function LayerThumbnail({ layer, className }: { layer: Layer; className?: string }) {
  const source = layer.kind === "image" ? layer.source : undefined;
  const [objectUrl, setObjectUrl] = useState<{ file: Blob; url: string }>();

  useEffect(() => {
    if (!(source instanceof Blob)) return;
    const url = URL.createObjectURL(source);
    setObjectUrl({ file: source, url });
    return () => URL.revokeObjectURL(url);
  }, [source]);

  const url =
    typeof source === "string" ? source : objectUrl?.file === source ? objectUrl?.url : undefined;
  const Icon = LayerIcons[layer.kind];
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center overflow-hidden rounded-md border border-border/80 bg-muted text-muted-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {url ? (
        <img alt="" src={url} draggable={false} className="size-full object-cover" />
      ) : (
        <Icon className="size-3.5" />
      )}
    </span>
  );
}
