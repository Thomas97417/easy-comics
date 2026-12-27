import { useContext } from "react";
import { ChevronDown } from "lucide-react";
import {
  chatModels, imageModels, providerNames, studioOnly, type ProviderConnections,
} from "@my-better-t-app/backend/agent/models";
import { BillingContext } from "@/components/subscription/access";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { availableQuota, insufficientImages } from "@/lib/comic/agent/limits";
import { StudioMenu } from "../studio-controls";
import { ModelChoices, useModelChoices, type Model } from "./model-choices";
import type { Turn } from "./types";

export function useTurnModel(turn: Turn, selected: string, count = 1) {
  const sub = useContext(BillingContext)?.subscription;
  const locked = sub?.tier === "pro" && studioOnly(selected);
  const imageRate = sub?.imageRates[selected];
  const rate = selected === turn.settings.imageModel ? turn.imageQuota ?? imageRate : imageRate;
  const estimate = rate && rate * count;
  const insufficient = !!sub && (Object.prototype.hasOwnProperty.call(imageModels, selected)
    ? insufficientImages(sub, estimate)
    : sub.chatAvailable[selected] === false);
  const projectedRemaining = sub && !locked && !insufficient && estimate !== undefined
    ? Math.max(0, availableQuota(sub) - estimate) : undefined;
  return { locked, estimate, projectedRemaining, insufficient: !locked && insufficient, sub };
}

export function TurnModel({ image, value, change, connections, busy }: {
  image: boolean;
  value: string;
  change: (value: string) => void;
  connections: ProviderConnections;
  busy: boolean;
}) {
  const models: Record<string, Model> = image ? imageModels : chatModels;
  const choices = useModelChoices(models, connections, value);
  const model = models[value];
  if (!model) return null;
  const label = image ? "Modèle d’illustration" : "Modèle de conversation";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={<Button type="button" variant="link" size="sm" />}
        className="h-auto max-w-full p-0 text-left text-[11px] whitespace-normal" disabled={busy}>
        {model.label} via {providerNames[model.provider]}{model.provider !== "trame" && " · compte personnel"}
        <ChevronDown aria-hidden="true" />
      </DropdownMenuTrigger>
      <StudioMenu side="top" className="w-72 max-w-[calc(100vw-1rem)] overscroll-contain [scrollbar-width:thin]">
        <ModelChoices label={label} choices={choices} closeOnClick
          value={value} onSelect={change} disabled={busy} />
      </StudioMenu>
    </DropdownMenu>
  );
}
