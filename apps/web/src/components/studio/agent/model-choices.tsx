import { providerNames, type AgentProvider, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import {
  DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu";

export function ModelChoices<T extends string>({
  label,
  models,
  connections,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  models: Record<T, { label: string; provider: AgentProvider; usage?: string }>;
  connections: ProviderConnections;
  value: T;
  disabled: boolean;
  onSelect: (model: T) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">{label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value} onValueChange={onSelect} disabled={disabled}>
        {(Object.keys(models) as T[]).map((model) => {
          const { label, provider, usage } = models[model];
          if (provider === "trame" && !connections.trame && model !== value) return null;
          return (
            <DropdownMenuRadioItem key={model} value={model} disabled={provider === "trame" && !connections.trame} closeOnClick>
              <span className="flex flex-col leading-tight">
                {label}
                <span className="text-[11px] text-muted-foreground">
                  {providerNames[provider]}{usage && " · " + usage}{connections[provider] ? "" :
                    provider === "trame" ? " · Abonnement requis" : " · À connecter"}
                </span>
              </span>
            </DropdownMenuRadioItem>
          );
        })}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}
