import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Link } from "@tanstack/react-router";
import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { ComicLoadMore } from "@/components/comics/comic-layout";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { formatComicDate } from "@/lib/comic/format";
import { SettingsPanel } from "./settings-card";

const moderation = api.comicInteractions;

export function ModerationPanel() {
  const reports = usePaginatedQuery(moderation.reports, {}, { initialNumItems: 10 });
  const blocks = usePaginatedQuery(moderation.blocked, {}, { initialNumItems: 10 });
  const remove = useMutation(moderation.removeComment);
  const dismiss = useMutation(moderation.dismissReport);
  const unblock = useMutation(moderation.unblock);
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState<string>();

  async function apply(action: () => Promise<unknown>, message: string) {
    if (pending) return;
    setPending(true);
    try {
      await action();
      setConfirm(undefined);
      toast.success(message);
    } catch (error) {
      toast.error(comicActionMessage(error, "Action impossible. Réessayez."));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6 text-sm">
      <SettingsPanel className="space-y-4 p-5">
        <h2 className="comic-type text-2xl">Signalements à examiner</h2>
        {!reports.results.length && <p className="text-muted-foreground">{reports.isLoading ? "Chargement…" : "Aucun signalement en attente."}</p>}
        {reports.results.map(item => (
          <article key={item._id} className="space-y-3 border-t pt-4 wrap-anywhere">
            <div className="flex flex-wrap justify-between gap-2">
              <h3 className="font-bold">{item.publicationId ?
                <Link className="underline" to="/publications/$publicationId" params={{ publicationId: item.publicationId }} hash="commentaires">{item.title}</Link> : item.title}</h3>
              <span className="text-muted-foreground">{formatComicDate(item._creationTime)}</span>
            </div>
            <p>Commentaire de <b>{item.author}</b></p>
            <blockquote className="rounded-lg bg-muted p-3 whitespace-pre-wrap">{item.original}</blockquote>
            {item.original !== item.body && <p className="whitespace-pre-wrap"><b>Texte modifié · </b>{item.body}</p>}
            <p><b>Motif · </b>{item.reason}</p>
            <div className="flex flex-wrap gap-2">
              {confirm === item._id ? <>
                <Button variant="outline" disabled={pending} onClick={() => setConfirm(undefined)}>Annuler</Button>
                <Button variant="destructive" disabled={pending}
                  onClick={() => void apply(() => remove({ commentId: item.commentId }), "Commentaire supprimé.")}>Confirmer la suppression</Button>
              </> : <>
                <Button variant="outline" disabled={pending} onClick={() => void apply(() => dismiss({ id: item._id }), "Signalement classé.")}>
                  Classer sans suite
                </Button>
                <Button variant="destructive" disabled={pending} onClick={() => setConfirm(item._id)}>Supprimer le commentaire</Button>
              </>}
            </div>
          </article>
        ))}
        <ComicLoadMore status={reports.status} onMore={() => reports.loadMore(10)} />
      </SettingsPanel>
      <SettingsPanel className="space-y-4 p-5">
        <h2 className="comic-type text-2xl">Membres bloqués</h2>
        {!blocks.results.length && <p className="text-muted-foreground">{blocks.isLoading ? "Chargement…" : "Aucun membre bloqué."}</p>}
        {blocks.results.map(member => (
          <div className="flex items-center justify-between gap-3 border-t pt-3" key={member._id}>
            <span className="wrap-anywhere">{member.name}</span>
            <Button variant="outline" disabled={pending} onClick={() => void apply(() => unblock({ id: member._id }), "Membre débloqué.")}>
              Débloquer
            </Button>
          </div>
        ))}
        <ComicLoadMore status={blocks.status} onMore={() => blocks.loadMore(10)} />
      </SettingsPanel>
    </div>
  );
}
