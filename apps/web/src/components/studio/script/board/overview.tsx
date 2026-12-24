import { ChevronLeft, ChevronRight, Lightbulb, Sparkles, Unlink, Waypoints } from "lucide-react";
import { threadColors } from "@my-better-t-app/backend/story-plan";
import { Button } from "@/components/ui/button";
import { beatTitle, openQuestions, type StoryThread } from "@/lib/comic/story/plan";
import { TextField } from "../../inspector-fields";
import { colorNames, colors } from "./palette";
import type { Board } from "./use-board";

function ThreadEditor({ board, item }: { board: Board; item: StoryThread }) {
  const count = board.plan.beats.filter(b => b.thread === item.id).length;
  return (
    <>
      <Button variant="ghost" size="sm" className="-ml-2 cursor-pointer rounded-md" onClick={() => board.editThread(undefined)}>
        <ChevronLeft /> Vue d’ensemble
      </Button>
      <h3 className="text-sm font-semibold">Fil narratif</h3>
      <TextField label="Nom du fil" value={item.name} autoFocus maxLength={80}
        onCommit={value => board.updateThread(item.id, { name: value.trim() || item.name })} />
      <div className="flex items-center gap-3 p-1">
        {threadColors.map(color => (
          <button key={color} type="button" aria-label={colorNames[color]} aria-pressed={item.color === color}
            className="size-6 cursor-pointer rounded-full ring-offset-2 ring-offset-card aria-pressed:ring"
            style={{ backgroundColor: colors[color] }} onClick={() => board.updateThread(item.id, { color })} />
        ))}
      </div>
      <Button className="w-full cursor-pointer rounded-md" onClick={() => board.add()}>Ajouter une carte à ce fil</Button>
      {board.plan.threads.length > 1 && (count ? (
        <p className="text-muted-foreground">Déplace les cartes vers un autre fil avant de retirer celui-ci.</p>
      ) : (
        <Button variant="ghost" className="cursor-pointer rounded-md" onClick={() => {
          board.change(plan => ({ ...plan, threads: plan.threads.filter(t => t.id !== item.id) }));
          board.pickThread(undefined);
          board.focus();
        }}>Retirer le fil vide</Button>
      ))}
    </>
  );
}

export function Overview({ board }: { board: Board }) {
  if (board.editing) return <ThreadEditor board={board} item={board.editing} />;
  const { plan, editor, series, author } = board;
  const questions = openQuestions(plan);
  const loose = plan.beats.filter(b => !plan.links.some(link => link.from === b.id || link.to === b.id));
  const pending = plan.beats.filter(b => series ? !b.chapter : !editor.comic.pages.some(page => page.id === b.pageId));
  const groups = [
    { name: "Indices et questions en suspens", Icon: Lightbulb, beats: questions },
    { name: "Cartes isolées", Icon: Unlink, beats: loose },
    { name: series ? "Sans chapitre" : "Scènes à placer", Icon: Waypoints, beats: pending },
  ];
  const label = series ? "Scénario de la série" : "Scénario général";
  const planned = !series && author.series.chapter ? author.series.plan.beats.filter(b => b.chapter === author.series.chapter) : [];
  return (
    <>
      <div>
        <h3 className="text-sm font-semibold">{label}</h3>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
          {series ? author.series.shared ? (author.series.cloud ? "Carte privée partagée avec les chapitres de cette série." :
            "Carte privée partagée entre les chapitres sur cet appareil uniquement.") :
            "Cette carte reste dans le projet. Tu pourras l’importer après avoir rattaché le chapitre à une série." :
            "Que veut ton personnage ? Quel obstacle se dresse sur son chemin ?"}
        </p>
      </div>
      <TextField multiline commitOnPause label={label} value={plan.summary} maxLength={60000}
        className="field-sizing-content min-h-40 max-h-80 text-[13px]"
        placeholder={series ? "Thème, enjeux, évolution des personnages, fin envisagée…" : "L’intrigue, les enjeux, le point de bascule…"}
        onCommit={summary => series ? board.change(current => ({ ...current, summary })) : editor.setScenario(summary)} />
      {series && author.series.shared && author.series.importable && !plan.summary && !plan.beats.length && (
        <Button variant="outline" className="w-full cursor-pointer rounded-md"
          onClick={() => board.change(() => author.series.importable!)}>Importer la trame locale</Button>
      )}
      <Button variant="outline" className="w-full cursor-pointer rounded-md border-primary/30 bg-accent/40"
        onClick={() => board.ask()}><Sparkles className="text-primary" /> Vérifier la cohérence avec l’IA</Button>
      {!!planned.length && (
        <div className="space-y-2 border-t pt-3">
          <h4 className="font-semibold">Prévu dans la série · Ch. {author.series.chapter}</h4>
          {planned.map(item => (
            <button type="button" key={item.id} className="block w-full cursor-pointer truncate text-left hover:text-primary"
              onClick={() => author.show("series", item.id)}>↗ {beatTitle(item)}</button>
          ))}
        </div>
      )}
      {plan.beats.length > 0 ? (
        <div className="space-y-2 border-t pt-4">
          <h4 className="font-semibold">À démêler</h4>
          {groups.every(group => !group.beats.length) && <p className="text-muted-foreground">Toutes les cartes sont reliées et placées.</p>}
          {groups.map(({ name, Icon, beats }) => !!beats.length && (
            <details key={name} className="group rounded-lg bg-muted/60 p-2.5">
              <summary className="flex cursor-pointer list-none items-center gap-2 font-medium">
                <Icon className="size-3.5 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">{name}</span>{beats.length}
                <ChevronRight className="size-3.5 group-open:rotate-90" />
              </summary>
              {beats.map(b => (
                <button key={b.id} className="mt-1.5 block w-full cursor-pointer truncate text-left text-muted-foreground hover:text-primary"
                  onClick={() => board.focus(b.id)}>{beatTitle(b)}</button>
              ))}
            </details>
          ))}
        </div>
      ) : (
        <div className="space-y-2 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
          <h4 className="flex items-center gap-2 font-semibold text-foreground"><Waypoints className="size-4 text-primary" /> Les fils du récit</h4>
          <p>Double-clique dans le vide pour créer une carte sans lien.</p>
          <p>Tire le point coloré vers une carte pour les relier, ou dans le vide pour créer la suite.</p>
          <p>Les indices sans réponse et les scènes à placer apparaîtront ici.</p>
        </div>
      )}
    </>
  );
}
