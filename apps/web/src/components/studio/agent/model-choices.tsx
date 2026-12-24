import { Fragment, useContext, useState, type Ref } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, LockKeyhole } from "lucide-react";
import { providerNames, studioOnly, type AgentProvider, type ModelUsage, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { BillingContext } from "@/components/subscription/access";
import { DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ModelUsageIndicator, usageLevel } from "./model-usage";

export type Choice<T extends string> = {
  value: T;
  label: string;
  detail: string;
  usage?: ModelUsage;
  summary?: string;
  unavailable?: string;
  group?: string;
  locked?: string;
};

export type Model = { label: string; provider: AgentProvider; usage: ModelUsage; benefit?: string };

export type ModelChoice<T extends string> = Choice<T> & { provider: AgentProvider };

export function useModelChoices<T extends string>(
  models: Record<T, Model>, connections: ProviderConnections, current: T,
): ModelChoice<T>[] {
  const sub = useContext(BillingContext)?.subscription;
  return (Object.keys(models) as T[]).flatMap((value) => {
    const { label, provider, usage, benefit } = models[value];
    const trame = provider === "trame";
    if (!connections[provider] && value !== current && (trame || connections.trame || provider === "openrouter")) return [];
    const studio = studioOnly(value);
    const group = trame ? (studio ? "Modèles Studio" : "Abonnement Trame")
      : provider === "openrouter" ? "OpenRouter · Compte personnel" : "Clés API personnelles";
    const detail = providerNames[provider];
    const unavailable = connections[provider] ? undefined : trame ? "Abonnement requis" : "À connecter";
    const locked = studio && sub?.tier === "pro" ? benefit ?? "Ce modèle fait partie de Trame Studio." : undefined;
    return [{ value, provider, label, group, detail, usage, unavailable, locked }];
  });
}

function ChoiceLabel({ choice }: { choice: Choice<string> }) {
  return (
    <span className="grid min-w-0 flex-1 leading-4">
      <span className="font-medium">{choice.label}</span>
      <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
        {choice.detail}
        {choice.usage && (
          <>
            <span aria-hidden="true">·</span>
            <ModelUsageIndicator usage={choice.usage} />
          </>
        )}
      </span>
    </span>
  );
}

export function ModelChoices<T extends string>({ choices, value, onSelect, disabled, label, id, selected, closeOnClick = false }: {
  label: string;
  choices: Choice<T>[];
  value: T;
  disabled: boolean;
  onSelect: (model: T) => void;
  id?: string;
  selected?: Ref<HTMLDivElement>;
  closeOnClick?: boolean;
}) {
  const [expanded, setExpanded] = useState<T>();
  const groups = [...new Set(choices.map((choice) => choice.group))];
  const ordered = [...choices].sort((a, b) =>
    Number(!!a.unavailable) - Number(!!b.unavailable) ||
    groups.indexOf(a.group) - groups.indexOf(b.group) ||
    usageLevel(a.usage) - usageLevel(b.usage)
  );
  return (
    <DropdownMenuRadioGroup
      id={id} aria-label={label} value={value} onValueChange={onSelect} disabled={disabled}
      className={cn("my-1 space-y-0.5", !closeOnClick && "ml-4 border-l border-input pl-2")}
    >
      {ordered.map((choice, index) => (
        <Fragment key={choice.value}>
          {choice.group && choice.group !== ordered[index - 1]?.group && (
            <div className="px-2 pt-2.5 pb-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
              {choice.group}
            </div>
          )}
          {choice.locked ? (
            <>
              <DropdownMenuItem
                disabled={disabled} closeOnClick={false}
                aria-expanded={expanded === choice.value}
                onClick={() => setExpanded(expanded === choice.value ? undefined : choice.value)}
                className="min-h-11 justify-between gap-1 py-1.5 aria-expanded:bg-accent"
              >
                <ChoiceLabel choice={choice} />
                <span className="flex shrink-0 items-center gap-1 rounded-sm border border-primary/25 bg-accent px-1.5 py-1 text-[10px] font-semibold text-accent-foreground">
                  <LockKeyhole aria-hidden="true" className="size-3" /> Studio
                </span>
              </DropdownMenuItem>
              {expanded === choice.value && (
                <div className="space-y-2 rounded-md bg-muted/60 p-2">
                  <p className="text-xs leading-4 text-pretty">{choice.locked}</p>
                  <p className="text-[11px] leading-4 text-muted-foreground">Studio inclut les modèles avancés. Votre consommation du mois est conservée.</p>
                  <DropdownMenuItem
                    render={<Link to="/settings" search={{ section: "subscription" }} target="_blank" rel="noopener" />}
                    className="comic-type justify-between bg-brand text-sm text-brand-foreground focus:bg-brand/90 focus:text-brand-foreground"
                  >
                    Passer à Trame Studio <ArrowUpRight aria-hidden="true" />
                  </DropdownMenuItem>
                </div>
              )}
            </>
          ) : (
            <DropdownMenuRadioItem
              ref={choice.value === value ? selected : undefined}
              value={choice.value}
              disabled={!!choice.unavailable}
              closeOnClick={closeOnClick}
              className="min-h-11 cursor-pointer gap-1.5 py-1.5 pr-7 focus:bg-muted focus:text-foreground focus:**:text-inherit focus-visible:ring-1 focus-visible:ring-ring data-checked:bg-accent data-checked:text-accent-foreground data-[disabled]:opacity-75"
            >
              <ChoiceLabel choice={choice} />
              {choice.unavailable && (
                <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium">{choice.unavailable}</span>
              )}
            </DropdownMenuRadioItem>
          )}
        </Fragment>
      ))}
    </DropdownMenuRadioGroup>
  );
}
