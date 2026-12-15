import type { Ref } from "react";
import { useMutation } from "convex/react";
import { BookOpen, Link2, SlidersHorizontal, Zap } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import {
  chatModels, imageModels, optionsSchema, providerNames,
  type AgentOptions, type AgentProvider, type ProviderConnections,
} from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import type { ConversationKey, OpenConnections } from "./types";

function ModelChoices<T extends string>({
  label,
  models,
  connections,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  models: Record<T, { label: string; provider: AgentProvider }>;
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
          const { label, provider } = models[model];
          return (
            <DropdownMenuRadioItem key={model} value={model} closeOnClick>
              <span className="flex flex-col leading-tight">
                {label}
                <span className="text-[11px] text-muted-foreground">
                  {providerNames[provider]}{connections[provider] ? "" : " · À connecter"}
                </span>
              </span>
            </DropdownMenuRadioItem>
          );
        })}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

export function useAgentSettings(draftKey: string, conversationKey: ConversationKey, settings: AgentOptions) {
  const configure = useMutation(api.agent.studio.configure).withOptimisticUpdate((store, args) => {
    const query = { draftKey: args.draftKey, conversationKey: args.conversationKey };
    const studio = store.getQuery(api.agent.studio.get, query);
    if (studio) store.setQuery(api.agent.studio.get, query, { ...studio, settings: optionsSchema.parse(args.settings) });
  });

  function change(patch: Partial<AgentOptions>) {
    void configure({ draftKey, conversationKey, settings: { ...settings, ...patch } }).catch((error) =>
      toast.error(comicActionMessage(error, "Réglages indisponibles.")),
    );
  }

  return change;
}

export function Options({
  change,
  settings,
  connections,
  openConnections,
  toggleReferences,
  referencesId,
  referencesOpen,
  referencesTrigger,
  count,
  disabled,
}: {
  change: ReturnType<typeof useAgentSettings>;
  settings: AgentOptions;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  toggleReferences: () => void;
  referencesId: string;
  referencesOpen: boolean;
  referencesTrigger: Ref<HTMLButtonElement>;
  count: number;
  disabled: boolean;
}) {
  const { direct } = settings;

  return (
    <>
      <ActionTooltip
        disabled={disabled}
        description={
          <div className="grid gap-0.5">
            <span className="font-semibold">{direct ? "Mode Direct" : "Mode Aperçu"}</span>
            <span className="leading-4">
              {disabled
                ? "Réglable après la demande en cours."
                : direct
                  ? "Applique le résultat automatiquement."
                  : "Présente le résultat avant application."}
            </span>
          </div>
        }
      >
        <Button
          type="button"
          role="switch"
          aria-label="Application directe"
          aria-checked={direct}
          variant="outline"
          disabled={disabled}
          onClick={() => change({ direct: !direct })}
          className="h-7 cursor-pointer gap-1.5 rounded-full px-1.5 text-muted-foreground aria-checked:border-brand/45 aria-checked:bg-brand/10 aria-checked:text-brand"
        >
          <Zap aria-hidden="true" className="size-3.5" />
          <span
            aria-hidden="true"
            className="inline-flex h-3 w-5 items-center rounded-full bg-muted p-0.5 group-aria-checked/button:bg-brand/20"
          >
            <span className="size-2 rounded-full bg-muted-foreground motion-safe:transition-transform group-aria-checked/button:translate-x-2 group-aria-checked/button:bg-brand" />
          </span>
        </Button>
      </ActionTooltip>
      <ActionTooltip description="Références de personnages et de style">
        <IconButton
          ref={referencesTrigger}
          label={count ? `Références (personnages et style) · ${count}` : "Références (personnages et style)"}
          title={undefined}
          aria-expanded={referencesOpen}
          aria-controls={referencesOpen ? referencesId : undefined}
          className="relative"
          onClick={toggleReferences}
        >
          <BookOpen aria-hidden="true" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-brand ring-1 ring-background"
            />
          )}
        </IconButton>
      </ActionTooltip>
      <DropdownMenu modal={false}>
        <ActionTooltip description="Modèles et réglages">
          <DropdownMenuTrigger render={<IconButton label="Modèles et réglages" title={undefined} />}>
            <SlidersHorizontal aria-hidden="true" />
          </DropdownMenuTrigger>
        </ActionTooltip>
        <StudioMenu side="top" align="center" className="min-w-58 max-w-[calc(100vw-1rem)]">
          <ModelChoices
            label="Modèle de conversation"
            models={chatModels}
            connections={connections}
            value={settings.chatModel}
            disabled={disabled}
            onSelect={(chatModel) => change({ chatModel })}
          />
          <DropdownMenuSeparator className="mx-1 my-1" />
          <ModelChoices
            label="Modèle d’illustration"
            models={imageModels}
            connections={connections}
            value={settings.imageModel}
            disabled={disabled}
            onSelect={(imageModel) => change({ imageModel })}
          />
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuItem onClick={() => openConnections()}>
            <Link2 aria-hidden="true" />
            Gérer les connexions IA
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </>
  );
}
