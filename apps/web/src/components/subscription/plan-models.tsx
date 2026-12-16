import { Check, ImageIcon, LockKeyhole, MessageSquareText, Sparkles } from "lucide-react";
import { trameChat, trameImages } from "@my-better-t-app/backend/agent/models";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { planNames } from "./access";

type Tier = keyof typeof planNames;

const groups = [
  { label: "Scénario et dialogues", icon: MessageSquareText, models: Object.values(trameChat) },
  { label: "Illustration et retouche", icon: ImageIcon, models: Object.values(trameImages) },
];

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
  const studio = tier === "studio";
  const count = groups.reduce((total, { models }) => total + models.filter((model) => model.tier === tier).length, 0);
  return (
    <div className="space-y-4">
      <p className={cn("flex items-center gap-2 border-y py-2 text-[13px] font-semibold",
        studio && "border-primary/25 text-primary")}>
        <Sparkles aria-hidden="true" className="size-4 shrink-0" />
        {studio ? `Tout Pro + ${count} modèles avancés` : `${count} modèles inclus sans clé API`}
      </p>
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
                <ModelRow key={model.model} label={model.label} included={studio || model.tier === "pro"} />
              ))}
            </TableBody>
          </Table>
        ))}
      </div>
    </div>
  );
}
