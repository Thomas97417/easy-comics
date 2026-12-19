import { useEffect } from "react";
import { comicFonts, textFont, type ComicFont } from "@/lib/comic/fonts";
import { ChoiceField } from "./inspector-fields";

const fonts = (Object.keys(comicFonts) as ComicFont[]).map((value) => ({
  value,
  name: comicFonts[value].name,
  style: { font: textFont(value, 14) },
}));

type Props = {
  value: ComicFont;
  disabled?: boolean;
  onPreview?: (font: ComicFont | null) => void;
  onSelect: (font: ComicFont) => void;
};

export function FontField({ value, disabled, onPreview, onSelect }: Props) {
  useEffect(() => () => onPreview?.(null), [onPreview]);

  return (
    <ChoiceField
      label="Police"
      options={fonts}
      value={value}
      disabled={disabled}
      onPreview={onPreview}
      onSelect={(font) => { if (font !== value) onSelect(font); }}
    />
  );
}
