import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useMutation } from "convex/react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comicActionMessage } from "@/lib/comic/errors";
import { comicButton } from "../comic-layout";

export type Collection = { _id: Id<"comicCollections">; name: string };

export function CollectionForm({ collection, seriesId, onSaved }: {
  collection?: Collection;
  seriesId?: Id<"series">;
  onSaved?: (id: Id<"comicCollections">) => void;
}) {
  const id = useId();
  const [name, setName] = useState(collection?.name ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const create = useMutation(api.comicCollections.create);
  const rename = useMutation(api.comicCollections.rename);

  async function submit() {
    if (pending || !name.trim()) return;
    setPending(true);
    setError("");
    try {
      if (collection) {
        await rename({ collectionId: collection._id, name });
        onSaved?.(collection._id);
      } else {
        const next = await create({ name, seriesId });
        setName("");
        onSaved?.(next);
      }
    } catch (error) {
      setError(comicActionMessage(error, "Impossible d’enregistrer cette collection."));
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="space-y-2" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <Label htmlFor={id} className="text-sm font-semibold">{seriesId ? "Nouvelle collection" : "Nom de la collection"}</Label>
      <div className="flex gap-2">
        <Input id={id} required maxLength={60} value={name} disabled={pending} placeholder="Ex. Aventure"
          className="h-10 rounded-md text-sm md:text-sm" onChange={event => setName(event.target.value)} />
        <Button type="submit" disabled={pending || !name.trim()} className={comicButton}>
          {collection ? "Renommer" : seriesId ? "Créer et ajouter" : "Créer"}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
