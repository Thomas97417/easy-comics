import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, LockKeyhole, Sparkles, Trash2 } from "lucide-react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { ReferencePreview } from "../../agent/reference-preview";
import { useStory } from "../story-studio";
import { useGuide } from "./use-guide";

export function GuideEditor({ preview, focus }: { preview: ReferencePreview; focus: boolean }) {
  const { show } = useStory();
  const { guide, series, onCardChange, title } = preview;
  const editor = useGuide(preview);
  const [deletion, setDeletion] = useState<typeof guide>();
  const confirming = !!guide && deletion?._id === guide._id && deletion.description === guide.description;
  const field = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (focus) field.current?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <>
      <p className="text-pretty text-muted-foreground">
        Décrivez le monde, ses règles et le ton du récit. Placez les événements à venir sur les cartes.
      </p>
      <div className="flex min-h-44 flex-1 flex-col gap-2">
        <Textarea ref={field} aria-label={storyGuideName} disabled={editor.saving || confirming}
          className="studio-scroll-area field-sizing-fixed min-h-32 flex-1 resize-none rounded-lg bg-background p-3 text-[13px] leading-relaxed"
          value={editor.text} onChange={event => editor.change(event.target.value)} maxLength={editor.limit}
          placeholder="Dans cette ville, chaque mensonge efface un souvenir. Le récit mêle mystère et humour noir." />
        <div className="flex items-start justify-between gap-2 text-[11px] leading-4 text-muted-foreground">
          <span className="flex min-w-0 items-start gap-1">
            <LockKeyhole className="mt-0.5 size-3 shrink-0" />
            {series ? "Privé · Tous les chapitres" : "Privé · Ce projet"}
          </span>
          <span className="shrink-0 tabular-nums">{editor.text.length} / {editor.limit}</span>
        </div>
      </div>
      {editor.conflict ? (
        <div role="alert" className="space-y-1">
          <p>Le texte a changé ailleurs. Copiez votre version avant de recharger.</p>
          <Button size="sm" variant="outline" onClick={editor.cancel}>Recharger le texte enregistré</Button>
        </div>
      ) : confirming ? (
        <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 p-3">
          <p>Supprimer ce texte {series ? "de tous les chapitres de la série" : "du projet"} et de ses références IA ?</p>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" disabled={editor.saving} onClick={() => setDeletion(undefined)}>Annuler</Button>
            <Button size="sm" variant="destructive" disabled={editor.disabled}
              onClick={async () => { await editor.commit(true); setDeletion(undefined); }}>Supprimer</Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2">
          {guide && !editor.dirty && (
            <Button variant="ghost" size="icon-sm" className="mr-auto text-muted-foreground hover:text-destructive"
              aria-label="Supprimer Histoire et univers" title="Supprimer Histoire et univers"
              disabled={editor.disabled} onClick={() => setDeletion(guide)}><Trash2 /></Button>
          )}
          {editor.dirty && <Button variant="ghost" size="sm" aria-label="Annuler les modifications du texte"
            disabled={editor.saving} onClick={editor.cancel}>Annuler</Button>}
          {guide && !editor.dirty && !editor.saving ?
            <span className="inline-flex items-center gap-1 text-muted-foreground"><Check className="size-3.5" /> Texte enregistré</span> :
            <Button size="sm" className="rounded-md" disabled={editor.disabled || !editor.dirty || !editor.text.trim()}
              onClick={() => void editor.commit()}>{editor.saving ? "Enregistrement…" : "Enregistrer le texte"}</Button>}
        </div>
      )}
      {editor.error && <p role="alert" className="text-destructive">{editor.error}</p>}
      <section className="space-y-2 border-t pt-4">
        <label className="flex items-center gap-1.5">
          <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
          <span className="font-semibold">{guide ? "Joindre le texte entier" : "Partage avec l’IA"}</span>
          {guide && <Switch aria-label="Joindre Histoire et univers à cette conversation" className="ml-auto"
            checked={guide.enabled} disabled={editor.disabled} onCheckedChange={enabled => onCardChange(guide, enabled)} />}
        </label>
        <p className="text-pretty text-muted-foreground" aria-live="polite">
          {guide ? guide.enabled ? <>L’IA reçoit le texte enregistré à chaque message dans « <span className="wrap-anywhere">{title}</span> ».</> :
            <>Ce texte reste hors de la conversation « <span className="wrap-anywhere">{title}</span> ».</> :
            "Une fois enregistré, le texte entier sera joint par défaut à chaque message."}
          {editor.dirty && " Les modifications non enregistrées ne sont pas jointes."}
        </p>
        <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          onClick={() => show("references")}>Voir les références IA <ArrowUpRight className="size-3.5" /></button>
      </section>
    </>
  );
}
