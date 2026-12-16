import { ImageIcon, MessageSquareText, Sparkles } from "lucide-react";
import { trameChat, trameImages } from "@my-better-t-app/backend/agent/models";
import { cn } from "@/lib/utils";
import type { planNames } from "./access";

type Tier = keyof typeof planNames;

function modelsFor(tier: Tier) {
  const filter = (model: { tier: Tier }) => model.tier === tier;
  return [
    { label: "Scénario et dialogues", icon: MessageSquareText, models: Object.values(trameChat).filter(filter) },
    { label: "Illustration et retouche", icon: ImageIcon, models: Object.values(trameImages).filter(filter) },
  ];
}

export function PlanModels({ tier }: { tier: Tier }) {
  const studio = tier === "studio";
  const sections = modelsFor(tier);
  const count = sections.reduce((total, group) => total + group.models.length, 0);
  return (
    <div className="space-y-4">
      <p className={cn("flex items-center gap-2 border-y py-2 text-[13px] font-semibold",
        studio && "border-primary/25 text-primary")}>
        <Sparkles aria-hidden="true" className="size-4 shrink-0" />
        {studio ? `Tout Pro + ${count} modèles avancés` : `${count} modèles inclus sans clé API`}
      </p>
      <dl className="grid gap-4 @min-[33rem]:grid-cols-2">
        {sections.map(({ label, icon: Icon, models }) => (
          <div key={label}>
            <dt className="flex items-center gap-2 text-sm font-semibold">
              <Icon aria-hidden="true" className="size-4 text-primary" />
              {label}
            </dt>
            <dd className="mt-1 pl-6 text-[13px] leading-5 text-muted-foreground">
              {models.map(({ label }) => <span key={label} className="block">{label}</span>)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
