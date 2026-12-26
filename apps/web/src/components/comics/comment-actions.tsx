import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxCommentLength } from "@my-better-t-app/backend/comic-file";
import { Link, useLocation } from "@tanstack/react-router";
import type { FunctionReturnType } from "convex/server";
import { useConvexAuth, useMutation } from "convex/react";
import { Ban, Ellipsis, Flag, PencilLine, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { ComicDialogContent } from "./comic-dialog";

const interactions = api.comicInteractions;
type Comment = FunctionReturnType<typeof interactions.listComments>["page"][number];
const titles = { edit: "Modifier le commentaire", remove: "Supprimer le commentaire", report: "Signaler le commentaire", block: "Bloquer ce membre" };
const labels = { edit: "Enregistrer", remove: "Supprimer", report: "Envoyer le signalement", block: "Bloquer" };
const messages = { edit: "Commentaire modifié.", remove: "Commentaire supprimé.", report: "Signalement transmis.", block: "Membre bloqué." };
type Choice = keyof typeof titles;

export function CommentActions({ comment }: { comment: Comment }) {
  const { isAuthenticated } = useConvexAuth();
  const retour = useLocation({ select: location => location.href });
  const [choice, setChoice] = useState<Choice>();
  const [text, setText] = useState("");
  const [previous, setPrevious] = useState("");
  const [busy, setBusy] = useState(false);
  const edit = useMutation(interactions.editComment);
  const remove = useMutation(interactions.removeComment);
  const block = useMutation(interactions.block);
  const report = useMutation(interactions.report);
  const input = choice === "edit" || choice === "report";

  async function submit() {
    if (!choice || busy) return;
    setBusy(true);
    const target = { commentId: comment._id };
    try {
      if (choice === "edit") await edit({ ...target, body: text, previous });
      if (choice === "report") await report({ ...target, reason: text });
      if (choice === "remove") await remove(target);
      if (choice === "block") await block(target);
      toast.success(messages[choice]);
      setChoice(undefined);
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de terminer cette action."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ml-auto">
      <DropdownMenu>
        <DropdownMenuTrigger aria-label={`Options du commentaire de ${comment.authorName}`}
          render={<Button variant="ghost" size="icon-sm" className="rounded-md" />}><Ellipsis /></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="rounded-lg">
          {comment.own && <DropdownMenuItem onClick={() => {
            setPrevious(comment.body); setText(comment.body); setChoice("edit");
          }}><PencilLine /> Modifier</DropdownMenuItem>}
          {!comment.own && (isAuthenticated ?
            <DropdownMenuItem onClick={() => { setText(""); setChoice("report"); }}><Flag /> Signaler</DropdownMenuItem> :
            <DropdownMenuItem render={<Link to="/sign-in" search={{ retour }} />}><Flag /> Se connecter pour signaler</DropdownMenuItem>)}
          {comment.canBlock && <DropdownMenuItem onClick={() => setChoice("block")}><Ban /> Bloquer ce membre</DropdownMenuItem>}
          {comment.canRemove && <DropdownMenuItem onClick={() => setChoice("remove")}><Trash2 /> Supprimer</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
      {choice && <Dialog open onOpenChange={open => { if (!open && !busy) setChoice(undefined); }}>
        <ComicDialogContent title={titles[choice]} description={comment.authorName} busy={busy}>
          <div className="space-y-4 p-5 text-sm">
            {choice === "remove" && <p>Le commentaire sera définitivement supprimé pour tout le monde.</p>}
            {choice === "report" && <p>Le créateur du chapitre et l’équipe de modération pourront lire votre motif. Votre nom restera masqué.</p>}
            {choice === "block" && <p>Ses commentaires seront masqués pour vous. Ce membre ne pourra plus commenter vos chapitres. Vous pourrez le débloquer dans les paramètres de modération.</p>}
            {input && <Textarea value={text} onChange={e => setText(e.target.value)} disabled={busy}
              aria-label={choice === "edit" ? "Commentaire" : "Motif"} placeholder={choice === "edit" ? "Votre commentaire…" : "Décrivez le problème…"}
              rows={4} maxLength={choice === "edit" ? maxCommentLength : 500} />}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setChoice(undefined)}>Annuler</Button>
              <Button variant={choice === "remove" ? "destructive" : "default"} disabled={busy || (input && !text.trim())}
                onClick={() => void submit()}>{labels[choice]}</Button>
            </div>
          </div>
        </ComicDialogContent>
      </Dialog>}
    </div>
  );
}
