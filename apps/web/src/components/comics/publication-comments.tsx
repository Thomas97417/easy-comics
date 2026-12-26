import { Link, useLocation } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { maxCommentLength } from "@my-better-t-app/backend/comic-file";
import { useConvexAuth, useMutation, usePaginatedQuery } from "convex/react";
import { MessageCircle, Send } from "lucide-react";
import { createContext, useContext, useState, type FormEvent, type ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { ComicLoading, ComicLoadMore, comicButton } from "./comic-layout";
import { CommentActions } from "./comment-actions";

function useCommentDraft() {
  const [body, setBody] = useState("");
  const [pending, setPending] = useState(false);
  return { body, setBody, pending, setPending };
}

const DraftContext = createContext<ReturnType<typeof useCommentDraft> | null>(null);

// Le formulaire change de parent en mode défilement. Le brouillon reste
// attaché au chapitre et à la session qui l’a ouvert.
export function CommentDraftProvider({ children }: { children: ReactNode }) {
  const draft = useCommentDraft();
  return <DraftContext value={draft}>{children}</DraftContext>;
}

function CommentForm({ publicationId }: { publicationId: Id<"publications"> }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: (location) => location.href });
  const addComment = useMutation(api.comicInteractions.comment);
  const draft = useContext(DraftContext);
  if (isLoading || !draft) return null;
  const { body, setBody, pending, setPending } = draft;
  if (!isAuthenticated) {
    return <Link to="/sign-in" search={{ retour: returnTo }} className={cn(buttonVariants({ variant: "outline" }), comicButton)}>Se connecter pour commenter</Link>;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!body.trim() || pending) return;
    setPending(true);
    try {
      await addComment({ publicationId, body });
      setBody("");
    } catch (error) {
      toast.error(comicActionMessage(error, "Votre commentaire n’a pas pu être envoyé."));
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <Label htmlFor="comic-comment" className="text-sm">Votre commentaire</Label>
      <Textarea id="comic-comment" rows={3} value={body} maxLength={maxCommentLength} disabled={pending} onChange={(event) => setBody(event.target.value)} />
      <Button type="submit" className={comicButton} disabled={!body.trim() || pending}>
        <Send className="size-4" aria-hidden="true" /> {pending ? "Envoi…" : "Envoyer"}
      </Button>
    </form>
  );
}

export function PublicationComments({ publicationId, count, action }: { publicationId: Id<"publications">; count: number; action?: ReactNode }) {
  const { results, status, loadMore } = usePaginatedQuery(api.comicInteractions.listComments, { publicationId }, { initialNumItems: 12 });
  return (
    <section id="commentaires" aria-labelledby="publication-comments" className="space-y-5 border-t py-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="publication-comments" className="flex items-center gap-2 text-xl font-bold">
          <MessageCircle className="size-5 text-primary" aria-hidden="true" /> Commentaires <span className="text-sm text-muted-foreground">(<CompactCount count={count} />)</span>
        </h2>
        {action}
      </div>
      <CommentForm publicationId={publicationId} />
      {status === "LoadingFirstPage" ? <ComicLoading label="Chargement des commentaires…" /> : results.length ? (
        <ul className="space-y-5">
          {results.map((comment) => (
            <li key={comment._id} className="space-y-3">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <p className="text-sm font-bold wrap-anywhere">{comment.authorName}</p>
                <time dateTime={new Date(comment._creationTime).toISOString()} className="text-xs text-muted-foreground">{formatComicDate(comment._creationTime)}</time>
                {comment.editedAt && <span className="text-xs text-muted-foreground">Modifié</span>}
                <CommentActions comment={comment} />
              </div>
              <p className="relative w-fit max-w-full rounded-xl bg-muted px-4 py-2.5 text-sm leading-6 wrap-anywhere whitespace-pre-wrap before:absolute before:bottom-full before:left-4 before:border-r-[11px] before:border-b-8 before:border-r-transparent before:border-b-muted">
                {comment.body}
              </p>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-muted-foreground">{count ? "Aucun commentaire visible sur cette page." : "Aucun commentaire pour le moment."}</p>}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </section>
  );
}
