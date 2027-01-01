import { useState } from "react";
import { ArrowLeft, ArrowRight, Plus } from "lucide-react";
import { maxThreads } from "@my-better-t-app/backend/story-plan";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { emptyPlan } from "@/lib/comic/story/plan";
import { patterns, startPattern } from "@/lib/comic/story/templates";
import { cn } from "@/lib/utils";
import { colors } from "./palette";
import { ResumeChapter, StartScenes } from "./chapter-start";
import type { Board } from "./use-board";

function Preview({ pattern }: { pattern: typeof patterns[number] }) {
  const branch = pattern.threads.length > 1;
  const cards = pattern.beats.map(([title, type, , col, row]) => ({
    title, type, x: col * 218 + 10, y: branch ? (col === 1 ? row * 109 + 6 : 60) : 26,
    color: row ? colors.mint : colors.coral,
  }));
  return (
    <svg viewBox={branch ? "0 0 612 192" : "0 0 612 128"} className="mx-auto w-full max-w-[600px] overflow-visible" aria-hidden="true">
      {pattern.links.map(([from, to], i) => {
        const a = cards[from], b = cards[to];
        const start = a.x + 156, end = b.x;
        const path = from === 0 && to === 3 && cards[2].type === "Tournant"
          ? "M88 128 C88 230,524 230,524 128"
          : start > end ? `M${a.x + 78} ${a.y + 68}V${b.y}`
          : `M${start} ${a.y + 34}C${start + 36} ${a.y + 34},${end - 36} ${b.y + 34},${end} ${b.y + 34}`;
        return <path key={i} d={path} fill="none" stroke={a.color === colors.mint ? a.color : b.color} strokeWidth={2.2} />;
      })}
      {cards.map(({ title, type, x, y, color }, i) => (
        <g key={title} transform={`translate(${x} ${y})`}>
          <rect y="4" width="156" height="68" rx="11" fill="black" opacity=".08" />
          <rect width="156" height="68" rx="11" className="fill-card" stroke={color} strokeOpacity=".7" />
          <circle cx="18" cy="21" r="4" fill={color} />
          <text x="29" y="25" className="fill-muted-foreground text-[11px] font-medium">{type}</text>
          <text x="14" y="48" className="fill-foreground text-[13px] font-semibold">{title}</text>
          {!!i && <circle cy="34" r="4" fill={color} />}
          {i < cards.length - 1 && <circle cx="156" cy="34" r="4" fill={color} />}
        </g>
      ))}
    </svg>
  );
}

export function Starter({ board }: { board: Board }) {
  const [pattern, choose] = useState(patterns[0]);
  const [templates, setTemplates] = useState(false);
  const { comic } = board.editor;
  const resume = !board.series && !!(board.plan.summary.trim() || board.planned.length ||
    comic.pages.some(page => page.scene?.trim() || page.layers.length));
  function seed() {
    const starter = startPattern(pattern);
    const initial = emptyPlan.threads[0];
    const custom = board.plan.threads.filter(t => t.id !== initial.id || t.name !== initial.name || t.color !== initial.color);
    if (custom.length + starter.threads.length > maxThreads) return toast.error("Retire un fil vide avant d’ajouter ce modèle.");
    starter.threads.push(...custom);
    board.change(current => ({ ...current, ...starter }));
    board.focus(starter.beats[0].id);
  }
  return (
    <div className={cn("studio-scroll-area absolute inset-0 flex overflow-auto p-4",
      board.panelOpen && "@max-[768px]/board:bottom-(--panel-height) @min-[768px]/board:right-(--panel-width)")}>
      {resume && !templates ? <ResumeChapter board={board} templates={() => setTemplates(true)} /> :
        <div className="m-auto flex w-full max-w-2xl flex-col items-center gap-5 py-5 text-center">
          <div className="space-y-1">
            <h3 className="text-xl font-semibold tracking-tight @min-[640px]/board:text-2xl">{board.series ? "Trace le fil de ta série" : "Tisse ton chapitre"}</h3>
            <p className="text-xs text-muted-foreground">{board.series ?
              "Relie les rencontres, les indices et les révélations qui font avancer le récit." :
              "Commence par une idée libre ou choisis une structure à personnaliser."}</p>
          </div>
          <div className="flex flex-wrap justify-center rounded-lg border bg-card p-1 shadow-sm">
            {patterns.map(item => (
              <Button key={item.title} size="sm" variant="ghost" aria-pressed={pattern === item}
                className={cn("cursor-pointer rounded-md @max-[640px]/board:px-1.5 @max-[640px]/board:text-[11px]", item === pattern && "bg-accent text-accent-foreground")}
                onClick={() => choose(item)}>{item.title}</Button>
            ))}
          </div>
          <Preview pattern={pattern} />
          <div className="flex flex-wrap justify-center gap-2">
            <Button className="cursor-pointer rounded-md font-semibold" onClick={seed}>Utiliser cette trame <ArrowRight /></Button>
            <Button variant="outline" className="cursor-pointer rounded-md" onClick={() => board.add()}><Plus /> Idée libre</Button>
          </div>
          {resume ? <Button variant="link" className="cursor-pointer" onClick={() => setTemplates(false)}>
            <ArrowLeft /> Reprendre le chapitre
          </Button> : !board.series && !board.panelOpen && <div className="flex flex-wrap justify-center gap-4">
            <Button variant="link" className="h-auto cursor-pointer p-0" onClick={board.showOverview}>Écrire le scénario</Button>
            <StartScenes board={board} compact />
          </div>}
      </div>}
    </div>
  );
}
