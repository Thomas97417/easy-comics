import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ImagePlus, LoaderCircle, Palette, UserRound, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { uploadReference } from "@/lib/comic/agent/files";
import { comicActionMessage } from "@/lib/comic/cloud";
import { IconButton } from "../studio-controls";
import { SavedImage, Thumbnail } from "./thumbnail";
import type { Card } from "./types";

export function ReferenceForm({
  initial,
  initialKind,
  draftKey,
  selection,
  back,
}: {
  initial?: Card;
  initialKind: Card["kind"];
  draftKey: string;
  selection?: Blob | string;
  back: () => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [image, setImage] = useState(initial?.image);
  const [source, setSource] = useState<Blob | string>();
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const save = useMutation(api.agent.studio.saveCard);

  return (
    <form
      className="flex min-h-0 flex-1 flex-col"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          await save({
            draftKey,
            id: initial?._id,
            kind,
            name,
            description,
            image: source ? await uploadReference(draftKey, source) : image,
          });
          back();
        } catch (error) {
          toast.error(comicActionMessage(error, "Impossible d’enregistrer la fiche. Vérifiez l’image."));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="studio-scroll-area grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain px-4 py-4">
        <div role="group" aria-label="Type de fiche" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
          {([
            { value: "character", name: "Personnage", icon: UserRound },
            { value: "style", name: "Style", icon: Palette },
          ] as const).map(({ value, name, icon: Icon }) => (
            <Button
              key={value} type="button" variant="ghost" disabled={busy}
              aria-pressed={kind === value} onClick={() => setKind(value)}
              className="rounded-md text-muted-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs aria-pressed:[&_svg]:text-primary"
            >
              <Icon aria-hidden="true" /> {name}
            </Button>
          ))}
        </div>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Nom
          <Input
            className="rounded-md"
            value={name}
            disabled={busy}
            placeholder={kind === "character" ? "Ex. Iris" : "Ex. Encre et aquarelle"}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
          />
        </label>
        <label className="grid gap-1.5 text-[13px] font-medium">
          Description
          <Textarea
            className="rounded-md text-[13px] leading-5 font-normal"
            rows={3}
            value={description}
            disabled={busy}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={1500}
            placeholder={kind === "character"
              ? "Décrivez son visage, sa silhouette, sa tenue et ses signes distinctifs…"
              : "Précisez le trait, la palette, les textures et la lumière…"}
          />
        </label>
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
                onClick={() => {
                  setImage(undefined);
                  setSource(undefined);
                }}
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
      </div>
      <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-2.5">
        <Button
          type="button"
          variant="outline"
          className="cursor-pointer rounded-md"
          onClick={back}
          disabled={busy}
        >
          Annuler
        </Button>
        <Button
          type="submit"
          variant="secondary"
          className="rounded-md font-semibold"
          disabled={!name.trim() || busy}
          aria-busy={busy}
        >
          {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
