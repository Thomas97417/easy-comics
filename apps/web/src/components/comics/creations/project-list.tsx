import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { BookOpen, FileText, Globe2, LibraryBig, LockKeyhole, PencilLine, Send } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore } from "../comic-layout";

const rowAction = "h-9 gap-1.5 rounded-lg px-2.5 text-xs font-bold";

export function ProjectList() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(api.comicProjects.listMine,
    isAuthenticated ? {} : "skip", { initialNumItems: 12 });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement de vos projets…" />;
  if (!results.length) return (
    <ComicEmpty
      icon={LibraryBig} title="Aucun projet enregistré"
      detail="Dans l’atelier, cliquez sur Enregistrer pour retrouver vos projets ici."
      action={<Link to="/atelier" className={cn(buttonVariants({ variant: "outline" }), rowAction)}>Ouvrir mon brouillon local</Link>}
    />
  );
  return (
    <>
      <ul className="space-y-2.5">{results.map((project) => <ProjectRow key={project._id} project={project} />)}</ul>
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </>
  );
}

function ProjectRow({ project }: { project: SavedProject }) {
  const { _id, title, pageCount, updatedAt, publicationId } = project;
  return (
    <li className="grid items-center gap-3 rounded-xl border bg-card p-3.5 min-[640px]:grid-cols-[minmax(0,1fr)_auto]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border bg-muted text-primary">
          <FileText className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <h3 className="text-sm font-extrabold wrap-break-word">{title}</h3>
          <p className="flex flex-wrap items-center gap-x-1.5 text-xs leading-5 text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              {publicationId ? <Globe2 className="size-3" aria-hidden="true" /> : <LockKeyhole className="size-3" aria-hidden="true" />}
              {publicationId ? "Publié" : "Privé"}
            </span>
            <span aria-hidden="true">·</span> {comicPages(pageCount)} <span aria-hidden="true">·</span>
            <time dateTime={new Date(updatedAt).toISOString()}>{formatComicDate(updatedAt)}</time>
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Link to="/atelier" search={{ projet: _id }} aria-label={`Modifier ${title}`} className={cn(buttonVariants({ variant: "outline" }), rowAction)}>
          <PencilLine className="size-4" aria-hidden="true" /> Modifier
        </Link>
        {publicationId ? (
          <Link to="/publications/$publicationId" params={{ publicationId }} aria-label={`Lire ${title}`} className={cn(buttonVariants({ variant: "outline" }), rowAction)}>
            <BookOpen className="size-4" aria-hidden="true" /> Lire
          </Link>
        ) : (
          <Link to="/mes-creations" search={{ publier: _id }} aria-label={`Publier ${title}`} className={cn(buttonVariants(), rowAction)}>
            <Send className="size-4" aria-hidden="true" /> Publier
          </Link>
        )}
      </div>
    </li>
  );
}
