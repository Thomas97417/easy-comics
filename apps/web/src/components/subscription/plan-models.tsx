import { Check, ImageIcon, LockKeyhole, MessageSquareText } from "lucide-react";
import { trameChat, trameImages } from "@my-better-t-app/backend/agent/models";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { planNames } from "./access";

type Tier = keyof typeof planNames;

const groups = [
  { label: "Scénario et dialogues", icon: MessageSquareText, models: Object.values(trameChat) },
  { label: "Illustration et retouche", icon: ImageIcon, models: Object.values(trameImages) },
];

const total = groups.reduce((sum, { models }) => sum + models.length, 0);
const advanced = groups.reduce((sum, { models }) => sum + models.filter((model) => model.tier === "studio").length, 0);

function ModelSummary({ tier }: { tier: Tier }) {
  const studio = tier === "studio";
  return (
    <p className={cn(
      "print-panel agent-provider-print flex items-center gap-3.5 overflow-hidden rounded-sm px-4 py-2.5",
      studio ? "bg-accent text-accent-foreground" : "bg-muted",
    )}>
      <strong className="comic-type min-w-[1ch] -skew-x-6 text-center text-4xl">{studio ? total : total - advanced}</strong>{" "}
      <span aria-hidden="true" className="h-8 w-[3px] shrink-0 -skew-x-[14deg] bg-brand" />
      <span className="grid gap-0.5">
        <span className="text-sm leading-5 font-bold text-foreground">modèles inclus</span>{" "}
        <span className={cn("text-xs leading-4", !studio && "text-muted-foreground")}>
          {studio ? `dont ${advanced} modèles avancés` : "sans clé API"}
        </span>
      </span>
    </p>
  );
}

function ModelRow({ label, included }: { label: string; included: boolean }) {
  const access = included ? "Inclus" : "Réservé à Trame Studio";
  return (
    <TableRow className="border-border/65">
      <TableHead scope="row" className={cn("h-8 py-1.5 pl-6 font-normal whitespace-normal", !included && "text-muted-foreground")}>
        {label}
      </TableHead>
      <TableCell className="w-6 p-1" title={access}>
        {included ? (
          <Check aria-hidden="true" strokeWidth={3} className="size-4 rounded-[4px] bg-emerald-600 p-0.5 text-white dark:bg-emerald-500 dark:text-brand-foreground" />
        ) : (
          <LockKeyhole aria-hidden="true" className="size-4 text-amber-700 dark:text-amber-300" />
        )}
        <span className="sr-only">{access}</span>
      </TableCell>
    </TableRow>
  );
}

export function PlanModels({ tier }: { tier: Tier }) {
  return (
    <div className="space-y-4">
      <ModelSummary tier={tier} />
      <div className="grid gap-x-8 gap-y-4 @min-[33rem]:grid-cols-2">
        {groups.map(({ label, icon: Icon, models }) => (
          <Table key={label} className="caption-top text-[13px] leading-5">
            <TableCaption className="mt-0 pb-1 text-left text-sm font-semibold text-foreground">
              <span className="flex items-center gap-2">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" />
                {label}
                <span className="sr-only"> · {planNames[tier]}</span>
              </span>
            </TableCaption>
            <TableBody>
              {models.map((model) => (
                <ModelRow key={model.model} label={model.label} included={tier === "studio" || model.tier === "pro"} />
              ))}
            </TableBody>
          </Table>
        ))}
      </div>
    </div>
  );
}
