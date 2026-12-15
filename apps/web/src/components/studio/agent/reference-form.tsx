import { useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { uploadReference } from "@/lib/comic/agent/files";
import { comicActionMessage } from "@/lib/comic/cloud";
import { IconButton } from "../studio-controls";
import { ChoiceField } from "../inspector-fields";
import { SavedImage, Thumbnail } from "./thumbnail";
import type { Card } from "./types";

export function ReferenceForm({
  initial,
  draftKey,
  selection,
  back,
}: {
  initial?: Card;
  draftKey: string;
  selection?: Blob | string;
  back: () => void;
}) {
  const [kind, setKind] = useState<Card["kind"]>(initial?.kind ?? "character");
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
        <div className="grid gap-1 font-medium">
          <span>Type de fiche</span>
          <ChoiceField
            label="Type de fiche"
            disabled={busy}
            value={kind}
            onSelect={setKind}
            options={[
              { value: "character", name: "Personnage" },
              { value: "style", name: "Style" },
            ]}
          />
        </div>
        <label className="grid gap-1 font-medium">
          Nom
          <Input
            className="rounded-md"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            required
          />
        </label>
        <label className="grid gap-1 font-medium">
          Description
          <Textarea
            className="rounded-md text-[13px]"
            rows={3}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={1500}
            placeholder="Silhouette, couleurs, vêtements, trait…"
          />
        </label>
        <div className="grid gap-2 border-t pt-3">
          <p className="font-medium">
            Image de référence <span className="font-normal text-muted-foreground">· facultative</span>
          </p>
          {(source || image) && (
            <div className="flex w-fit items-center gap-2 rounded-md border bg-muted/45 p-1.5">
              {source ? (
                <Thumbnail source={source} alt="Référence" />
              ) : (
                image && <SavedImage draftKey={draftKey} file={image} alt="Référence" />
              )}
              <IconButton
                label="Retirer l’image"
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
            {selection && (
              <Button
                variant="ghost"
                type="button"
                disabled={busy}
                className="cursor-pointer rounded-md"
                onClick={() => setSource(selection)}
              >
                Utiliser la sélection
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
