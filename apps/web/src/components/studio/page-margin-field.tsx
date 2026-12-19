import type { ComicPage } from "@/lib/comic/model";
import { maximumPageMargin, pageMargin } from "@/lib/comic/page-margins";
import { NumberField } from "./inspector-fields";
import { usePagePreview } from "./number-preview";

type Props = { page: ComicPage; inline?: boolean; vertical?: boolean; onChange: (margin: number) => void };

export function PageMarginField({ page, inline, vertical, onChange }: Props) {
  const margin = pageMargin(page);
  const preview = usePagePreview();
  return (
    <NumberField
      label={vertical ? "Marge de séquence" : "Marge de page"}
      value={margin}
      prefix={inline ? "Marge" : undefined}
      suffix="px"
      min={0}
      max={maximumPageMargin(page)}
      onPreview={preview("margin")}
      className={inline
        ? "w-27 border-border bg-background/80 pr-6 pl-11 text-right hover:border-primary/50"
        : undefined}
      onCommit={(value) => {
        if (value !== margin) onChange(value);
      }}
    />
  );
}
