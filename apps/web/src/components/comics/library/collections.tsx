import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery } from "convex/react";
import { ArrowLeft, ChevronRight, Folder, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { comicActionMessage } from "@/lib/comic/errors";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { collectionCreateButton, comicButton, ComicEmpty, ComicLoading } from "../comic-layout";
import { CollectionForm, type Collection } from "./collection-form";
import { SeriesShelf, type LibraryDisplay } from "./library-lists";

export function CollectionEditor({ collection, disabled }: { collection?: Collection; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const title = collection ? "Renommer la collection" : "Nouvelle collection";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger title={title} disabled={disabled} render={
        <Button variant={collection ? "outline" : "brand"} className={collection ? comicButton : collectionCreateButton} />
      }>
        {collection ? <><Pencil aria-hidden="true" />Renommer</> : (
          <><Plus aria-hidden="true" strokeWidth={2.5} /><span className="@max-[33rem]/toolbar:sr-only">{title}</span></>
        )}
      </DialogTrigger>
      <ComicDialogContent title={title}>
        <div className="p-5 sm:p-6">
          <CollectionForm collection={collection} onSaved={id => {
            setOpen(false);
            if (!collection) void navigate({ to: "/bibliotheque", search: { vue: "collections", collection: id } });
          }} />
        </div>
      </ComicDialogContent>
    </Dialog>
  );
}

function RemoveCollection({ collection }: { collection: Collection }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const remove = useMutation(api.comicCollections.remove);
  const navigate = useNavigate();

  async function confirm() {
    setPending(true);
    try {
      await remove({ collectionId: collection._id });
      await navigate({ to: "/bibliotheque", search: { vue: "collections" }, replace: true });
    } catch (error) {
      setError(comicActionMessage(error, "Impossible de supprimer la collection."));
      setPending(false);
    }
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger title="Supprimer la collection" aria-label="Supprimer la collection"
        render={<Button variant="outline" size="icon" className="size-10 rounded-md hover:text-destructive" />}>
        <Trash2 aria-hidden="true" />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="wrap-anywhere">Supprimer « {collection.name} » ?</AlertDialogTitle>
          <AlertDialogDescription>
            Les séries resteront dans vos autres listes. Votre historique et votre progression seront conservés.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending} className={comicButton}>Annuler</AlertDialogCancel>
          <AlertDialogAction variant="destructive" className={comicButton} disabled={pending} onClick={() => void confirm()}>
            Supprimer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function Collections({ selected, display }: { selected?: string; display: LibraryDisplay }) {
  const data = useQuery(api.comicCollections.list, {});
  if (!data) return <ComicLoading label="Chargement des collections…" />;
  const collection = data.collections.find(item => item._id === selected);
  if (collection) return (
    <>
      <Link to="/bibliotheque" search={{ vue: "collections" }} className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary">
        <ArrowLeft aria-hidden="true" className="size-4" /> Mes collections
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="comic-type section-title min-w-0 text-2xl wrap-anywhere sm:text-3xl">{collection.name}</h2>
        <div className="flex items-center gap-2">
          <CollectionEditor collection={collection} />
          <RemoveCollection collection={collection} />
        </div>
      </div>
      <SeriesShelf view="collections" shelf={collection._id} display={display} />
    </>
  );
  return (
    <>
      <h2 className="comic-type section-title text-2xl sm:text-3xl">Mes collections</h2>
      {!data.collections.length ? (
        <ComicEmpty icon={Folder} title="Aucune collection"
          detail="Créez une collection pour regrouper vos séries par thème, par envie ou par ordre de lecture." />
      ) : (
        <ul className={cn("grid grid-cols-1 gap-3 sm:gap-4", display.layout === "grid" && "sm:grid-cols-2")}>
          {data.collections.map(({ _id, name }) => (
            <li key={_id}>
              <Link to="/bibliotheque" search={{ vue: "collections", collection: _id }}
                className={cn("group flex h-full items-center gap-4 rounded-xl border bg-card p-5 font-semibold", "hover:border-primary/60 hover:text-primary")}>
                <Folder aria-hidden="true" className="size-8 shrink-0 fill-accent text-primary" />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
