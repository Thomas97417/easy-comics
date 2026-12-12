import { useState } from "react";
import { useMutation } from "convex/react";
import { Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { uploadReference } from "@/lib/comic/agent/files";
import { comicActionMessage } from "@/lib/comic/cloud";
import type { Card } from "./types";
import { SavedImage, Thumbnail } from "./thumbnail";
import { IconButton } from "../studio-controls";
import { ChoiceField } from "../inspector-fields";

type Props = { draftKey: string; cards: Card[]; selection?: Blob | string; close: () => void };

export function References({ draftKey, cards, selection, close }: Props) {
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  const remove = useMutation(api.agent.studio.removeCard);
  return (
    <Dialog
      open
      onOpenChange={(v) => {
        if (!v) close();
      }}
    >
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-2xl p-5 sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Personnages et style</DialogTitle>
          <DialogDescription>
            Ces fiches privées accompagnent chaque demande de ce projet. Décrivez les traits à conserver d’une
            case à l’autre.
          </DialogDescription>
        </DialogHeader>
        {editing ? (
          <ReferenceForm
            initial={editing === "new" ? undefined : editing}
            draftKey={draftKey}
            selection={selection}
            back={() => setEditing(null)}
          />
        ) : (
          <div className="grid gap-2">
            {cards.map((card) => (
              <div key={card._id} className="flex items-center gap-2 rounded-xl border p-2">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  onClick={() => setEditing(card)}
                >
                  {card.image && <SavedImage draftKey={draftKey} file={card.image} alt={card.name} />}
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">
                      {card.kind === "style" ? "Style" : "Personnage"}
                    </p>
                    <p className="truncate font-semibold">{card.name}</p>
                    <p className="line-clamp-2 break-words text-muted-foreground">{card.description}</p>
                  </div>
                </button>
                <IconButton
                  label={"Supprimer " + card.name}
                  onClick={() => {
                    if (window.confirm("Supprimer cette fiche du projet ?")) {
                      void remove({ draftKey, id: card._id }).catch(() =>
                        toast.error("Suppression impossible."),
                      );
                    }
                  }}
                >
                  <Trash2 />
                </IconButton>
              </div>
            ))}
            <Button
              className="cursor-pointer rounded-lg"
              disabled={cards.length >= 8}
              onClick={() => setEditing("new")}
            >
              <Plus /> Ajouter une fiche ({cards.length}/8)
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReferenceForm({
  initial,
  draftKey,
  selection,
  back,
}: Pick<Props, "draftKey" | "selection"> & { initial?: Card; back: () => void }) {
  const [kind, setKind] = useState<Card["kind"]>(initial?.kind ?? "character");
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [image, setImage] = useState(initial?.image);
  const [source, setSource] = useState<Blob | string>();
  const [busy, setBusy] = useState(false);
  const save = useMutation(api.agent.studio.saveCard);
  return (
    <form
      className="grid gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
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
      <ChoiceField
        label="Type de fiche"
        value={kind}
        onSelect={setKind}
        options={[
          { value: "character", name: "Personnage" },
          { value: "style", name: "Style" },
        ]}
      />
      <label className="grid gap-1 font-medium">
        Nom
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </label>
      <label className="grid gap-1 font-medium">
        Description
        <Textarea
          rows={4}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1500}
          placeholder="Silhouette, couleurs, vêtements, trait…"
        />
      </label>
      {(source || image) && (
        <div className="flex items-center gap-1">
          {source ? (
            <Thumbnail source={source} alt="Référence" />
          ) : (
            <SavedImage draftKey={draftKey} file={image!} alt="Référence" />
          )}
          <IconButton
            label="Retirer l’image"
            onClick={() => {
              setImage(undefined);
              setSource(undefined);
            }}
          >
            <X />
          </IconButton>
        </div>
      )}
      <label className="grid cursor-pointer gap-1 font-medium">
        Image de référence
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="min-w-0 text-xs file:mr-2 file:cursor-pointer file:rounded-md file:bg-muted file:p-2"
          onChange={(e) => {
            if (e.target.files?.[0]) setSource(e.target.files[0]);
            e.target.value = "";
          }}
        />
      </label>
      {selection && (
        <Button variant="outline" type="button" onClick={() => setSource(selection)}>
          Utiliser l’image sélectionnée
        </Button>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={back} disabled={busy}>
          Retour
        </Button>
        <Button type="submit" className="rounded-lg" disabled={!name.trim() || busy}>
          {busy ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </div>
    </form>
  );
}
