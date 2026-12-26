import { MessageSquareText, Paperclip } from "lucide-react";
import { cn } from "@/lib/utils";
import { SharedPlan } from "../script/agent-context";
import { GuideReference } from "./guide-reference";
import { NarrativeMemory } from "./narrative-memory";
import { ReferenceItem } from "./reference-item";
import type { ReferencePreview, ReferenceRow } from "./reference-preview";
import { SeriesRecap } from "./series-recap";

function RowContent({ row, preview }: { row: ReferenceRow; preview: ReferencePreview }) {
  switch (row.kind) {
    case "plan": return <SharedPlan plan={preview.plan} sharing={preview.sharing} busy={preview.busy} />;
    case "memory": return <NarrativeMemory preview={preview} />;
    case "guide": return <GuideReference preview={preview} />;
    case "card": return <ReferenceItem card={row.card} preview={preview} />;
    case "recap": return <SeriesRecap recap={row.recap} busy={preview.busy} />;
  }
  const Icon = row.kind === "file" ? Paperclip : MessageSquareText;
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 font-medium wrap-anywhere">{row.name}</span>
    </div>
  );
}

type Props = {
  preview: ReferencePreview;
  rows: ReferenceRow[];
  label: string;
  active?: boolean;
};

export function ReferenceList({ preview, rows, label, active }: Props) {
  if (!rows.length) return null;
  return (
    <div className="space-y-2">
      <h4 className="font-semibold text-muted-foreground">{label}</h4>
      <ul aria-label={label} className={cn("divide-y rounded-xl border bg-card", active && "border-primary/35")}>
        {rows.map(row => {
          const id = row.kind === "card" ? row.card._id : row.kind === "file" ? "file-" + row.index : row.kind;
          const target = row.kind === "card" ? row.card.kind : row.kind === "guide" ? "story" : undefined;
          return (
            <li key={id} data-reference={id} data-target={target} className="scroll-my-4">
              <RowContent row={row} preview={preview} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
