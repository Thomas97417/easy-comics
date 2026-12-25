import { useState } from "react";
import { useMutation } from "convex/react";
import { LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { uploadReference } from "@/lib/comic/agent/files";
import { comicActionMessage } from "@/lib/comic/cloud";
import { ReferenceImage } from "./reference-image";
import type { Card, Conversation } from "./types";

export function ReferenceForm({
  initial,
  kind,
  draftKey,
  series,
  selection,
  back,
}: {
  initial?: Card;
  kind: Exclude<Card["kind"], "story">;
  draftKey: string;
  series?: Conversation["series"];
  selection?: Blob | string;
  back: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [image, setImage] = useState(initial?.image);
  const [source, setSource] = useState<Blob | string>();
  const [busy, setBusy] = useState(false);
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
            seriesId: series?.id,
            id: initial?._id,
            kind,
            name,
            description,
            image: source ? await uploadReference(draftKey, source) : image,
          });
          back();
        } catch (error) {
          toast.error(comicActionMessage(error, "Impossible d’enregistrer la fiche."));
        } finally {
          setBusy(false);
        }
      }}
    >
      {series && (
        <p className="shrink-0 border-b bg-muted/40 px-4 py-2 text-xs text-pretty wrap-anywhere text-muted-foreground">
          Cette fiche s’applique à tous les chapitres de « {series.title} ».
        </p>
      )}
      <div className="studio-scroll-area grid min-h-0 flex-1 content-start gap-3 overflow-y-auto overscroll-contain px-4 py-4">
        <p className="text-pretty text-muted-foreground">
          Quand cette fiche est active, sa description et son image guident aussi les illustrations.
        </p>
        <label className="grid gap-1.5 text-[13px] font-medium">
          {kind === "character" ? "Nom du personnage" : "Nom du style"}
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
          {kind === "character" ? "Description du personnage" : "Description du style"}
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
        <ReferenceImage
          draftKey={initial?.draftKey ?? draftKey}
          busy={busy}
          image={image}
          source={source}
          selection={selection}
          setSource={setSource}
          clear={() => {
            setImage(undefined);
            setSource(undefined);
          }}
        />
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
          disabled={busy || !name.trim()}
          aria-busy={busy}
        >
          {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
