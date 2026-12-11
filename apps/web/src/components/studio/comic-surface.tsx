import { useLayoutEffect, useRef } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { paintPage, preparePage } from "@/lib/comic/paint";

type Props = {
  page: ComicPage;
  previewWidth?: number;
  label?: string;
  className?: string;
};

export function ComicSurface({ page, previewWidth, label, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let active = true;
    paintPage(canvas, page);
    void preparePage(page, true).then(() => {
      if (active) paintPage(canvas, page);
    });
    return () => {
      active = false;
    };
  }, [page]);

  return (
    <canvas
      ref={ref}
      width={previewWidth ?? page.width}
      height={
        previewWidth
          ? Math.max(1, Math.round((previewWidth * page.height) / page.width))
          : page.height
      }
      className={className}
      style={{ backgroundColor: page.background }}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  );
}
