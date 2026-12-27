import { cardText } from "@my-better-t-app/backend/story-content";
import { ArrowUpRight, EyeOff, LocateFixed, LockKeyhole, MessageCircle, Plus, Type, Zap } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ComicPage } from "@/lib/comic/model";
import { lineKey, scriptLabels, type ScriptLine } from "@/lib/comic/script";
import { TextField } from "../inspector-fields";
import { IconButton } from "../studio-controls";
import { beatTitle } from "@/lib/comic/story/plan";
import { useStory } from "./story-studio";
import { CharacterField } from "./character-field";
import { colors } from "./board/palette";

export type ScriptSection = { page: ComicPage; number: number; scene: boolean; lines: ScriptLine[] };
export type Locate = (pageId: string, ids: string[]) => void;
const icons = { bubble: MessageCircle, text: Type, sound: Zap };

export const writingClass = "field-sizing-content min-h-12 max-h-80 resize-none border-input bg-background px-3 py-2.5 text-sm font-normal leading-relaxed";

type Props = {
  section: ScriptSection;
  editor: ComicEditor;
  onLocate: Locate;
  filtered: boolean;
};

export function ScriptPage({ section: { page, number, scene, lines }, editor, onLocate, filtered }: Props) {
  const [added, setAdded] = useState<string>();
  const author = useStory();
  const beats = author.chapter.beats.filter(b => b.pageId === page.id);
  const protectedIds = editor.protectedIdsFor(page);
  const unit = editor.comic.webtoon ? "Séquence" : "Page";
  const name = `${unit} ${number}`;
  return (
    <section aria-label={page.name} className="space-y-3" onFocusCapture={added ? () => setAdded(undefined) : undefined}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="min-w-0 truncate text-sm font-semibold">
          {name}{page.name !== name && <span className="font-normal text-muted-foreground"> · {page.name}</span>}
        </h3>
        <Button type="button" variant="ghost" size="sm" className="cursor-pointer rounded-md text-muted-foreground"
          aria-label={`Ouvrir ${page.name} dans l’atelier`} onClick={() => onLocate(page.id, [])}>
          <span className="@max-[640px]/script:hidden">Voir dans l’atelier</span> <ArrowUpRight />
        </Button>
      </div>
      {scene && !!beats.length && (
        <div className="flex flex-wrap gap-1">
          {beats.map(b => (
            <Button key={b.id} size="sm" variant="outline" className="max-w-full cursor-pointer rounded-full"
              onClick={() => author.show("chapter", b.id)} title={cardText(b.body)}>
              <span className="size-2 shrink-0 rounded-full" style={{
                backgroundColor: colors[author.chapter.threads.find(t => t.id === b.thread)!.color],
              }} />
              <span className="truncate">{beatTitle(b)}</span>
            </Button>
          ))}
        </div>
      )}
      {scene && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-muted-foreground">Notes de scène · Hors planche</p>
          <TextField label={`Indications de scène · ${page.name}`} multiline commitOnPause value={page.scene ?? ""}
            className={writingClass + " min-h-10 bg-muted/50 text-[13px]"}
            placeholder="Décor, actions, intentions…"
            onCommit={value => editor.setScene(page.id, value)} />
        </div>
      )}
      {(lines.length > 0 || !filtered) && <p className="text-[11px] font-medium text-muted-foreground">Textes sur la planche</p>}
      {lines.map(line => {
        const { layer, kind, reply, group } = line;
        const Icon = icons[kind];
        const locked = line.locked || protectedIds.has(layer.id);
        const double = layer.kind === "bubble" && layer.bubbleStyle?.shape === "double";
        const title = scriptLabels[kind] + (double ? " " + (reply + 1) + "/2" : "");
        const label = [title, layer.name === title ? undefined : layer.name, group, page.name].filter(Boolean).join(" · ");
        const context = [group, layer.name === title ? undefined : layer.name].filter(Boolean).join(" / ");
        return (
          <div key={lineKey(line)} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-x-1 gap-y-1.5 @min-[640px]/script:grid-cols-[9rem_minmax(0,1fr)_auto] @min-[640px]/script:gap-x-3">
            <div className="flex min-w-0 items-center gap-2 @min-[640px]/script:grid @min-[640px]/script:gap-1">
              <div className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <Icon className="size-3.5 shrink-0" />
                <span className="truncate">{title}</span>
                {layer.hidden && <EyeOff className="size-3.5 shrink-0" aria-label="Masqué" />}
                {locked && <LockKeyhole className="size-3.5 shrink-0" aria-label="Lecture seule" />}
              </div>
              {kind === "bubble" ? (
                <CharacterField label={`Personnage · ${label}`} value={line.speaker ?? ""} placeholder="Personnage"
                  className="h-7 w-32 bg-muted/70 @min-[640px]/script:w-full" editable={!locked}
                  onCommit={value => editor.editScriptLine(page.id, line, "speaker", value)} />
              ) : null}
              {context && (kind !== "bubble" || group) && (
                <span className="truncate text-[11px] text-muted-foreground" title={context}>{context}</span>
              )}
            </div>
            <TextField label={label} multiline commitOnPause value={line.text} editable={!locked}
              autoFocus={added === layer.id} placeholder={kind === "bubble" ? "Écrire la réplique…" : "Écrire le texte…"}
              className={writingClass + " @max-[640px]/script:col-span-2 @max-[640px]/script:row-start-2"}
              onCommit={value => editor.editScriptLine(page.id, line, "text", value)} />
            <IconButton label={`Localiser · ${label}`} onClick={() => onLocate(page.id, [layer.id])}>
              <LocateFixed />
            </IconButton>
          </div>
        );
      })}
      {!filtered && (
        <div className="flex gap-2">
          {(["bubble", "text"] as const).map(kind => {
            const label = kind === "bubble" ? "Ajouter une bulle" : "Ajouter un texte";
            return (
              <Button key={kind} type="button" variant="outline" size="sm" className="cursor-pointer rounded-md"
                aria-label={label + " · " + page.name} onClick={() => setAdded(editor.addScriptLine(page, kind))}>
                <Plus /> {label}
              </Button>
            );
          })}
        </div>
      )}
    </section>
  );
}
