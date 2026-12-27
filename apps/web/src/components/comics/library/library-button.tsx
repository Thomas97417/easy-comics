import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { Bookmark, Folder, Library, Star, type LucideIcon } from "lucide-react";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { comicActionMessage } from "@/lib/comic/errors";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { comicButton, ComicLoading } from "../comic-layout";
import { CollectionForm } from "./collection-form";

type Series = { seriesId: Id<"series">; title: string };
type Shelf = FunctionArgs<typeof api.comicCollections.setItem>["shelf"];

function LibraryChoices({ seriesId }: Pick<Series, "seriesId">) {
  const items = useQuery(api.comicCollections.list, { seriesId });
  const change = useMutation(api.comicCollections.setItem);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  if (!items) return <ComicLoading />;

  async function toggle(shelf: Shelf, selected: boolean) {
    setPending(true);
    setError("");
    try {
      await change({ shelf, seriesId, selected });
    } catch (error) {
      setError(comicActionMessage(error, "Impossible de modifier la bibliothèque."));
    } finally {
      setPending(false);
    }
  }

  function option(id: Shelf, name: string, selected: boolean, Icon: LucideIcon) {
    return (
      <label key={id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2 hover:bg-muted">
        <Icon aria-hidden="true" className={cn("size-[18px] shrink-0", selected ? "text-primary" : "text-muted-foreground")} />
        <span className="min-w-0 flex-1 text-sm font-semibold wrap-anywhere">{name}</span>
        <Checkbox checked={selected} disabled={pending} onCheckedChange={checked => void toggle(id, checked)} className="size-5 rounded" />
      </label>
    );
  }

  return (
    <>
      <div className="p-2.5 sm:px-3">
        {option("later", "À lire plus tard", items.later, Bookmark)}
        {option("favorite", "Favoris", items.favorite, Star)}
        {!!items.collections.length && (
          <fieldset className="mt-3 min-w-0 border-t pt-1">
            <legend className="mx-3 px-1 text-xs font-medium text-muted-foreground">Mes collections</legend>
            <div className="max-h-52 overflow-y-auto overscroll-contain">
              {items.collections.map(({ _id, name, selected }) => option(_id, name, selected, Folder))}
            </div>
          </fieldset>
        )}
        {error && <p role="alert" className="px-3 py-2 text-sm text-destructive">{error}</p>}
      </div>
      <div className="border-t p-5 sm:px-6"><CollectionForm seriesId={seriesId} /></div>
    </>
  );
}

export function LibraryButton({ seriesId, title, compact, className }: Series & { compact?: boolean; className?: string }) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const returnTo = useLocation({ select: location => location.href });
  const portal = useRef<HTMLElement>(null);
  const name = compact ? `Classer « ${title} » dans ma bibliothèque` : "Ajouter à ma bibliothèque";
  const style = cn(buttonVariants({ variant: "outline" }), comicButton, compact && "size-10 p-0", className);
  const label = <><Library aria-hidden="true" />{!compact && "Bibliothèque"}</>;
  if (!isAuthenticated && !isLoading) {
    return (
      <Link to="/sign-in" search={{ retour: returnTo }} aria-label={name} title="Connectez-vous pour classer cette série" className={style}>
        {label}
      </Link>
    );
  }
  return (
    <Dialog onOpenChange={open => {
      if (open) portal.current = document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : null;
    }}>
      <DialogTrigger disabled={isLoading} aria-label={name} title={name} render={<Button variant="outline" className={style} />}>
        {label}
      </DialogTrigger>
      <ComicDialogContent title="Ma bibliothèque" description={title} portalContainer={portal}>
        <LibraryChoices seriesId={seriesId} />
      </ComicDialogContent>
    </Dialog>
  );
}
