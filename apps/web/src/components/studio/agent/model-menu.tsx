import { useState } from "react";
import { ArrowUpRight, Image, Link2, MessageSquareText, Mic, SlidersHorizontal } from "lucide-react";
import {
  chatModels, imageModels, providerForModel, providerNames, type AgentOptions, type AgentProvider,
  type PersonalProvider, type ProviderConnections,
} from "@my-better-t-app/backend/agent/models";
import { dictationModels, resolveDictation } from "@my-better-t-app/backend/agent/dictation";
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { speechRecognition } from "@/lib/comic/agent/dictation";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import { ModelSection, type Choice } from "./model-section";
import type { OpenConnections } from "./types";

type Props = {
  settings: AgentOptions;
  change: (patch: Partial<AgentOptions>) => void;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  disabled: boolean;
};

function modelChoices<T extends string>(
  models: Record<T, { label: string; provider: AgentProvider; usage?: string }>, connections: ProviderConnections, current: T,
): Choice<T>[] {
  return (Object.keys(models) as T[]).flatMap((value) => {
    const { label, provider, usage } = models[value];
    if (provider === "trame" && !connections.trame && value !== current) return [];
    const detail = providerNames[provider] + (usage ? " · " + usage : "");
    const unavailable = connections[provider] ? undefined : provider === "trame" ? "Abonnement requis" : "À connecter";
    return [{ value, label, detail, unavailable }];
  });
}

function dictationChoices(settings: AgentOptions, connections: ProviderConnections): Choice<NonNullable<AgentOptions["dictation"]>>[] {
  const { automatic } = resolveDictation(settings, connections);
  const channel = automatic ? providerNames[automatic] : "Navigateur";
  const followsChat = automatic === providerForModel(settings.chatModel);
  return [
    {
      value: "auto", label: "Automatique", summary: "Automatique · " + channel,
      detail: !automatic ? "Navigateur · Sans clé API" : followsChat ? "Même fournisseur que le chat" : "Compte disponible · " + channel,
    },
    {
      value: "browser", label: "Web Speech API", detail: "Navigateur · Sans clé API",
      summary: "Web Speech API · Navigateur", unavailable: speechRecognition() ? undefined : "Incompatible",
    },
    ...(Object.keys(dictationModels) as PersonalProvider[]).map((provider) => ({
      value: provider,
      label: dictationModels[provider].label,
      detail: providerNames[provider],
      unavailable: connections[provider] ? undefined : "À connecter",
    })),
  ];
}

export function ModelMenu({ settings, change, connections, openConnections, disabled }: Props) {
  const [section, setSection] = useState<"chat" | "image" | "dictation" | null>(null);
  function toggle(key: typeof section) {
    setSection((current) => current === key ? null : key);
  }

  return (
    <DropdownMenu modal={false} onOpenChange={(open) => { if (open) setSection(null); }}>
      <ActionTooltip description="Modèles et réglages">
        <DropdownMenuTrigger render={<IconButton label="Modèles et réglages" title={undefined} />}>
          <SlidersHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
      </ActionTooltip>
      <StudioMenu
        side="top"
        align="center"
        aria-label="Modèles et réglages"
        className="w-80 max-w-[calc(100vw-1rem)] overscroll-contain rounded-xl p-1.5 shadow-lg [scrollbar-width:thin]"
      >
        {disabled && <p className="px-2.5 py-2 text-muted-foreground">Réglages verrouillés pendant la demande.</p>}
        <ModelSection
          label="Conversation"
          icon={MessageSquareText}
          open={section === "chat"}
          toggle={() => toggle("chat")}
          choices={modelChoices(chatModels, connections, settings.chatModel)}
          value={settings.chatModel}
          disabled={disabled}
          select={(chatModel) => change({ chatModel })}
        />
        <ModelSection
          label="Illustration"
          icon={Image}
          open={section === "image"}
          toggle={() => toggle("image")}
          choices={modelChoices(imageModels, connections, settings.imageModel)}
          value={settings.imageModel}
          disabled={disabled}
          select={(imageModel) => change({ imageModel })}
        />
        <ModelSection
          label="Dictée vocale"
          icon={Mic}
          open={section === "dictation"}
          toggle={() => toggle("dictation")}
          choices={dictationChoices(settings, connections)}
          value={settings.dictation ?? "auto"}
          disabled={disabled}
          select={(dictation) => change({ dictation })}
        />
        <DropdownMenuSeparator className="mx-1.5 my-1" />
        <DropdownMenuItem
          className="min-h-9 cursor-pointer gap-2.5 px-2.5 font-medium text-muted-foreground"
          onClick={() => openConnections()}
        >
          <Link2 aria-hidden="true" />
          Gérer les connexions IA
          <ArrowUpRight aria-hidden="true" className="ml-auto size-3.5" />
        </DropdownMenuItem>
      </StudioMenu>
    </DropdownMenu>
  );
}
