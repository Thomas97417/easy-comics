import type { ReactNode } from "react";
import { MessageSquareText, Paperclip, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { SharedPlan } from "../script/agent-context";
import { GuideReference } from "./guide-reference";
import { NarrativeMemory } from "./narrative-memory";
import { ReferenceItem } from "./reference-item";
import type { ReferencePreview } from "./reference-preview";
import { SeriesRecap } from "./series-recap";
import type { Card } from "./types";

type Row = {
  id: string;
  target?: Card["kind"];
  content: ReactNode;
};

function Attachment({ icon: Icon, name }: { icon: LucideIcon; name: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 font-medium wrap-anywhere">{name}</span>
    </div>
  );
}

// Le compteur et les lignes se fondent sur le contenu de la demande en cours.
export function referenceLists(preview: ReferencePreview) {
  const { plan, sharing, story, includeMemory, guide, cards, recap, files, annotationCount, busy } = preview;
  const included: Row[] = [];
  const available: Row[] = [];
  const waiting: Row[] = [];
  const once: Row[] = [];

  const excerpts = plan.parts.length ? included : !plan.enabled && sharing.available ? available : waiting;
  excerpts.push({ id: "plan", content: <SharedPlan plan={plan} sharing={sharing} busy={busy} /> });
  const memory = !story.length ? waiting : includeMemory ? included : available;
  memory.push({ id: "memory", content: <NarrativeMemory preview={preview} /> });

  if (guide) {
    const group = guide.enabled ? included : available;
    group.push({ id: "guide", target: "story", content: <GuideReference preview={preview} /> });
  }
  for (const card of cards) {
    const group = card.enabled ? included : available;
    group.push({ id: card._id, target: card.kind, content: <ReferenceItem card={card} preview={preview} /> });
  }

  if (recap) {
    const group = recap.enabled ? once : recap.available ? available : waiting;
    group.push({ id: "recap", content: <SeriesRecap recap={recap} busy={busy} /> });
  }
  if (annotationCount) once.push({
    id: "annotations", content: <Attachment icon={MessageSquareText}
      name={annotationCount === 1 ? "1 annotation" : annotationCount + " annotations"} />,
  });
  files.forEach((name, i) => once.push({
    id: "file-" + i, content: <Attachment icon={Paperclip} name={name} />,
  }));
  return { included, once, available, waiting };
}

export function ReferenceList({ rows, label, active }: { rows: Row[]; label: string; active?: boolean }) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h4 className="font-semibold text-muted-foreground">{label}</h4>
      <ul aria-label={label} className={cn("divide-y rounded-xl border bg-card", active && "border-primary/35")}>
        {rows.map(({ id, target, content }) => (
          <li key={id} data-reference={id} data-target={target} className="scroll-my-4">{content}</li>
        ))}
      </ul>
    </div>
  );
}
