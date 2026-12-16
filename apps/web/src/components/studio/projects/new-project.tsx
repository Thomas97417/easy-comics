import { sampleBySlug, webtoonSamples } from "@my-better-t-app/backend/collection/webtoons";
import { useState } from "react";
import { FormatPicker } from "@/components/comics/format-picker";
import { Button } from "@/components/ui/button";
import {
  DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import type { StudioSearch } from "./project-tab";

export function NewProject({ dialog, onOpen, initialWebtoon }: {
  dialog: "new" | "sample"; onOpen: (search: StudioSearch) => void; initialWebtoon?: boolean;
}) {
  const blank = dialog === "new";
  const [webtoon, setWebtoon] = useState(!!initialWebtoon);
  function create(exemple?: StudioSearch["exemple"]) {
    onOpen({ brouillon: crypto.randomUUID(), exemple, webtoon: webtoon || undefined });
  }
  return (
    <DialogContent className="studio-scroll-area max-h-[calc(100svh-2rem)] overflow-y-auto rounded-xl p-5">
      <DialogHeader>
        <DialogTitle>{blank ? "Nouveau projet" : "Ouvrir un exemple"}</DialogTitle>
        <DialogDescription>
          Le brouillon s’ouvrira dans un nouvel onglet de l’atelier.
        </DialogDescription>
      </DialogHeader>
      <FormatPicker webtoon={webtoon} onChange={setWebtoon} />
      {!blank && webtoon && (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Ouvrir une copie dans un nouveau brouillon</p>
          {webtoonSamples.map((story) => (
            <Button key={story.slug} type="button" variant="outline" className="justify-between" onClick={() => create(story.slug)}>
              {story.title}<span className="truncate text-xs text-muted-foreground">
                {"chapter" in story ? `${sampleBySlug(story.seriesSlug)?.title} · Ch. ${story.chapter}` : story.tags[0]}
              </span>
            </Button>
          ))}
        </div>
      )}
      <DialogFooter>
        <DialogClose render={<Button variant="outline" className="rounded-lg" />}>
          Annuler
        </DialogClose>
        <Button className="rounded-lg" onClick={() => create(blank ? undefined : true)}>
          {blank ? "Créer le projet" : "Ouvrir l’exemple"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
