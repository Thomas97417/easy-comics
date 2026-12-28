import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth, useMutation } from "convex/react";
import { Link2 } from "lucide-react";
import { useContext, useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { useRouteList } from "@/hooks/use-route-list";
import type { StudioSave } from "@/hooks/use-studio-save";
import { comicActionMessage } from "@/lib/comic/errors";
import { ownSeries } from "@/lib/comic/route-lists";
import { hasStoryContent } from "@/lib/comic/story/plan";
import { ProjectTabContext } from "../projects/project-tab";
import { SeriesChoice, type SeriesOption } from "./series-choice";
import { useStory } from "./story-studio";

type Props = { editor: ComicEditor; save: StudioSave };

export function SeriesAttachment({ editor, save }: Props) {
  const { series } = useStory();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const ownerId = useContext(ProjectTabContext)?.ownerId;
  const retour = useLocation({ select: location => location.href });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const project = save.project;
  if (!open && (series.seriesId || series.loading || project?.publicationId || project?.scheduledAt)) return null;
  const unavailable = (editor.cloud && !save.cloud) || save.stale || save.problem === "conflict" || project === null;

  return (
    <Dialog open={open} onOpenChange={value => { if (!busy) setOpen(value); }}>
      <DialogTrigger title="Rattacher à une série" aria-label="Rattacher à une série"
        render={<Button variant="ghost" size="lg" className="rounded-lg @max-[384px]/chapterbar:w-9 @max-[384px]/chapterbar:px-0" />}>
        <Link2 className="text-primary" />
        <span className="@max-[384px]/chapterbar:hidden">Rattacher<span className="@max-[584px]/chapterbar:hidden"> à une série</span></span>
      </DialogTrigger>
      <DialogContent className="studio-scroll-area max-h-[90dvh] overflow-y-auto rounded-xl p-5 sm:max-w-md" showCloseButton={!busy}>
        <DialogHeader className="gap-2">
          <DialogTitle className="flex items-center gap-2 pr-6"><Link2 className="size-4 text-primary" /> Rattacher à une série</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            « {editor.comic.title} » restera un brouillon {editor.comic.webtoon ? "webtoon" : "BD"}. Aucune page ne sera publiée.
          </DialogDescription>
        </DialogHeader>
        {isLoading || (isAuthenticated && !ownerId) ? <p role="status">Chargement du compte…</p> :
          !isAuthenticated ? <>
            <p>Connecte-toi pour retrouver tes séries ou en créer une.</p>
            <Link to="/sign-in" search={{ retour }} className={buttonVariants()}>Se connecter</Link>
          </> : unavailable && !busy ?
            <p role="alert">Vérifie le compte et la version du projet dans l’atelier avant de le rattacher.</p> :
            open && <AttachmentForm editor={editor} save={save} busy={busy} setBusy={setBusy} close={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function AttachmentForm({ editor, save, busy, setBusy, close }: Props & {
  busy: boolean; setBusy: (busy: boolean) => void; close: () => void;
}) {
  const { series } = useStory();
  const { webtoon, seriesPlot } = editor.comic;
  const list = useRouteList(ownSeries, { webtoon: !!webtoon });
  const create = useMutation(api.comicSeries.create);
  const [mode, setMode] = useState<boolean>();
  const [created, setCreated] = useState<SeriesOption>();
  const [selection, select] = useState<string>();
  const [title, setTitle] = useState("");
  const [upload, setUpload] = useState(false);
  const [error, setError] = useState<string>();
  const options = created && !list.results.some(s => s._id === created._id) ? [created, ...list.results] : list.results;
  const creating = mode ?? (list.status === "Exhausted" && !options.length);
  const selected = options.find(s => s._id === selection);
  const disabled = busy || editor.savingToCloud;
  const needsUpload = !save.cloud && !upload && editor.saveStatus === "failed";
  const canSubmit = !disabled && !needsUpload && (creating ? !!title.trim() : !!selected);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setMode(creating);
    setError(undefined);
    let target: SeriesOption | undefined;
    try {
      target = creating ? await create({ title: title.trim(), description: "", webtoon }) : selected;
      if (!target) return;
      await save.attach(target._id, upload);
      series.setAttached(target._id);
      toast.success("Projet rattaché à « " + target.title + " ».");
      close();
    } catch (reason) {
      if (creating && target) {
        setCreated(target);
        select(target._id);
        setMode(false);
        setTitle("");
      }
      const message = target && reason instanceof Error ? reason.message :
        comicActionMessage(reason, "Impossible de créer la série. Réessaie.");
      setError((creating && target ? "Série créée. " : "") + message);
    } finally { setBusy(false); }
  }

  return (
    <form className="min-w-0 space-y-4" onSubmit={submit} aria-busy={busy}>
      <SeriesChoice options={options} selected={selected} select={item => select(item._id)}
        creating={creating} onCreateChange={setMode} title={title} onTitleChange={setTitle} disabled={disabled}
        loading={list.status.startsWith("Loading")} loadMore={list.status === "CanLoadMore" ? list.loadMore : undefined} />
      {hasStoryContent(seriesPlot) && <p className="text-muted-foreground">
        {creating ? "Tes cartes et tes fils de l’onglet Série seront repris dans la nouvelle série." :
          "La trame de l’onglet Série sera copiée sur ton compte si la série n’a pas encore de trame."}
      </p>}
      {!save.cloud && <label className="flex cursor-pointer items-center gap-2">
        <Checkbox className="rounded" checked={upload} onCheckedChange={setUpload} disabled={disabled} />
        Enregistrer aussi le projet sur mon compte
      </label>}
      {needsUpload && <p role="alert" className="text-destructive">Stockage local indisponible. Enregistre le projet sur ton compte pour continuer.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" className="cursor-pointer rounded-md" disabled={busy} />}>Annuler</DialogClose>
        <Button type="submit" className="cursor-pointer rounded-md" disabled={!canSubmit}>
          {busy ? "Rattachement…" : creating ? "Créer et rattacher" : "Rattacher le projet"}
        </Button>
      </DialogFooter>
    </form>
  );
}
