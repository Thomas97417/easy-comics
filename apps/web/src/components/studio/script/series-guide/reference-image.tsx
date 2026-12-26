import { useRef } from "react";
import { ImagePlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "../../studio-controls";
import { SavedImage, Thumbnail } from "../../agent/thumbnail";
import type { Card } from "../../agent/types";

type Props = {
  draftKey: string;
  busy: boolean;
  image?: Card["image"];
  source?: Blob | string;
  selection?: Blob | string;
  setSource: (source: Blob | string) => void;
  clear: () => void;
};

export function ReferenceImage({ draftKey, busy, image, source, selection, setSource, clear }: Props) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-2 border-t pt-3">
      <p className="text-[13px] font-medium">
        Image de référence <span className="font-normal text-muted-foreground">· facultative</span>
      </p>
      {(source || image) && (
        <div className="studio-workspace relative flex justify-center rounded-lg border p-2">
          {source ? (
            <Thumbnail source={source} alt="Référence" className="h-28 w-full border-0 object-contain" />
          ) : (
            image && <SavedImage draftKey={draftKey} file={image} alt="Référence" className="h-28 w-full border-0 object-contain" />
          )}
          <IconButton
            label="Retirer l’image"
            className="absolute top-2 right-2 size-7 border bg-card shadow-sm"
            disabled={busy}
            onClick={clear}
          >
            <X aria-hidden="true" />
          </IconButton>
        </div>
      )}
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          if (event.target.files?.[0]) setSource(event.target.files[0]);
          event.target.value = "";
        }}
      />
      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          variant="outline"
          className="cursor-pointer rounded-md"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <ImagePlus aria-hidden="true" /> {source || image ? "Changer l’image" : "Choisir une image"}
        </Button>
        {selection && selection !== source && (
          <Button
            variant="ghost"
            type="button"
            disabled={busy}
            className="cursor-pointer rounded-md"
            onClick={() => setSource(selection)}
          >
            <Thumbnail source={selection} alt="" className="size-5 rounded-sm" /> Utiliser la sélection
          </Button>
        )}
      </div>
    </div>
  );
}
