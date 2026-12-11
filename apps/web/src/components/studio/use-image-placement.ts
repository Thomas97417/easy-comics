import { useEffect, useState } from "react";
import { getImagePlacement } from "@/lib/comic/image-placement";
import { decodedImage, loadImage } from "@/lib/comic/images";
import type { ImageLayer, ImagePlacement } from "@/lib/comic/model";

export type ImageAdjustment = { layer: ImageLayer; placement?: ImagePlacement };

export function useImagePlacement(layer?: ImageLayer) {
  const source = layer?.source;
  const [loaded, setLoaded] = useState<{ source: ImageLayer["source"]; image: HTMLImageElement }>();

  useEffect(() => {
    if (source === undefined || decodedImage(source)) return;
    let active = true;
    void loadImage(source).then(
      (image) => {
        if (active) setLoaded({ source, image });
      },
      () => {},
    );
    return () => {
      active = false;
    };
  }, [source]);

  if (!layer) return;
  const image = loaded?.source === layer.source ? loaded.image : decodedImage(layer.source);
  return layer.imagePlacement ?? (image && getImagePlacement(layer, image));
}
