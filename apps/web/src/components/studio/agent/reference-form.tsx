import { useState } from "react";
import { useMutation } from "convex/react";
import { LoaderCircle, Palette, UserRound } from "lucide-react";
import { maxStoryGuideLength, storyGuideName } from "@my-better-t-app/backend/agent/cards";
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
  initialKind,
  draftKey,
  series,
  selection,
  back,
}: {
  initial?: Card;
  initialKind: Card["kind"];
  draftKey: string;
  series?: Conversation["series"];
  selection?: Blob | string;
  back: () => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [image, setImage] = useState(initial?.image);
  const [source, setSource] = useState<Blob | string>();
  const [busy, setBusy] = useState(false);
  const story = kind === "story";
  const limit = Math.max(maxStoryGuideLength, initial?.description.length ?? 0);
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
            previousText: story && series ? initial?.description : undefined,
            id: initial?._id,
            kind,
            name: story ? storyGuideName : name,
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
      {story ? (
        <div className="studio-scroll-area flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-4">
          <p className="text-pretty text-muted-foreground">
            Décrivez le fil conducteur, les règles de votre univers et les évolutions à venir.
            L’agent s’en inspire. Vous décidez quand les événements se produisent.
          </p>
          <label className="flex min-h-48 flex-1 flex-col gap-2 text-[13px] font-medium">
            Grandes lignes du scénario
            <Textarea
              className="studio-scroll-area flex-1 resize-none rounded-md text-[13px] leading-5 font-normal"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Dans cette ville, chaque mensonge efface un souvenir. Iris cherche son frère. Elle découvrira bien plus tard qu’il a choisi de disparaître."
              maxLength={limit}
              disabled={busy}
              required
            />
          </label>
          <div className="flex flex-wrap justify-between gap-1 text-[11px] text-muted-foreground">
            <span>{series ? "Privée · Toute la série" : "Partagée dans tout le projet"}</span>
            <span className="tabular-nums">{description.length} / {limit}</span>
          </div>
        </div>
      ) : (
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
      )}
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
          disabled={busy || !(story ? description : name).trim()}
          aria-busy={busy}
        >
          {busy && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
