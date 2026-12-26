import { ImagePlus } from "lucide-react";
import { useRef } from "react";
import { useObjectUrl } from "@/hooks/use-object-url";
import { Button } from "@/components/ui/button";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { resized } from "@/lib/comic/images";

export async function coverBytes(file: File) {
  const image = await resized(file, 1500, 0.9);
  return (image.size > 1024 * 1024 ? await resized(file, 1080, 0.8) : image).arrayBuffer();
}

type Props = {
  series?: OwnedSeries;
  value?: File | null;
  onChange: (file?: File | null) => void;
  disabled: boolean;
};

export function SeriesCover({ series, value, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const preview = useObjectUrl(value ?? undefined);
  const src = value ? preview : value === null ? null : series?.cover;
  return (
    <fieldset className="flex items-center gap-4" disabled={disabled}>
      <legend className="mb-2 text-sm font-bold">Couverture</legend>
      <div className="grid aspect-5/7 w-20 shrink-0 place-items-center overflow-hidden rounded-md border bg-muted">
        {src ? <img src={src} alt="Aperçu de la couverture" className="size-full object-cover object-top" /> :
          <ImagePlus aria-hidden="true" className="size-5 text-muted-foreground" />}
      </div>
      <div className="space-y-2">
        <input hidden type="file" accept="image/jpeg,image/png,image/webp" aria-label="Image de couverture" ref={input}
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            if (file) onChange(file);
            event.currentTarget.value = "";
          }} />
        <div className="flex flex-wrap gap-1">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>Choisir une image</Button>
          {value !== undefined ?
            <Button type="button" size="sm" variant="ghost" onClick={() => onChange()}>Annuler le changement</Button> :
            series?.customCover && <Button type="button" size="sm" variant="ghost" onClick={() => onChange(null)}>Revenir au chapitre</Button>}
        </div>
        <p className="text-xs text-muted-foreground">{value === null ? "La couverture du premier chapitre public sera utilisée." :
          "JPEG, PNG ou WebP. Un format vertical 5:7 est conseillé."}</p>
      </div>
    </fieldset>
  );
}
