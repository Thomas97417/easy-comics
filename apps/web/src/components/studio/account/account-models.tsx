import { Fragment, type RefObject } from "react";
import { Check, ChevronRight, Image, KeyRound, MessageSquareText, Sparkles } from "lucide-react";
import {
  chatModels, connectedPersonalProvider, imageModels, providerNames, type AgentOptions, type AgentProvider,
} from "@my-better-t-app/backend/agent/models";
import { buckets, quotaNames, type Bucket } from "@/components/subscription/usage-ring";
import { percent } from "@/components/subscription/usage";
import { Button } from "@/components/ui/button";
import { insufficientQuota } from "@/lib/comic/agent/limits";
import { useModelChoices, type ModelChoice } from "../agent/model-choices";
import { useStudioAgent } from "../agent/studio-agent";
import type { ConversationKey } from "../agent/types";
import { useAgentSettings } from "../agent/use-agent-settings";

const accounts: Record<AgentProvider, string> = {
  trame: "Trame", gemini: "Ma clé Gemini", openai: "Ma clé OpenAI", openrouter: "Mon compte OpenRouter",
};

function ProviderIcon({ provider }: { provider: AgentProvider }) {
  return provider === "trame"
    ? <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
    : <KeyRound aria-hidden="true" className="size-3.5 text-violet-700 dark:text-violet-300" />;
}

export function AccountModels({ draftKey, conversationKey, settings, onDraftSettings, disabled, bucket, navigate, rows }: {
  draftKey: string;
  conversationKey: ConversationKey;
  settings: AgentOptions;
  onDraftSettings?: (settings: AgentOptions) => void;
  disabled: boolean;
  bucket?: Bucket;
  navigate: (next?: Bucket) => void;
  rows: RefObject<Record<Bucket, HTMLButtonElement | null>>;
}) {
  const { connections, connection } = useStudioAgent();
  const change = useAgentSettings(draftKey, conversationKey, settings, onDraftSettings);
  const chat = useModelChoices(chatModels, connections, settings.chatModel);
  const images = useModelChoices(imageModels, connections, settings.imageModel);
  const sub = connection?.billing?.subscription;
  function warning(choice: ModelChoice<string>) {
    if (choice.locked) return "Studio requis";
    if (choice.unavailable) return choice.unavailable;
    if (insufficientQuota(sub, choice.value)) return "Limite insuffisante";
  }

  return (
    <div key={bucket ?? "overview"} className="p-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-150">
      {disabled && <p role="status" className="px-2 py-1 text-muted-foreground">Réglages verrouillés pendant la demande.</p>}
      {bucket === "chat" ? (
        <ModelList choices={chat} value={settings.chatModel} remaining={sub?.chat} warning={warning} disabled={disabled}
          select={(chatModel) => { change({ chatModel }); navigate(); }} />
      ) : bucket === "images" ? (
        <ModelList choices={images} value={settings.imageModel} remaining={sub?.images} warning={warning} disabled={disabled}
          select={(imageModel) => { change({ imageModel }); navigate(); }} />
      ) : (
        <>
          <h3 className="px-2 pt-1.5 pb-1 font-semibold">Facturation de cette conversation</h3>
          {buckets.map((key) => {
            const isChat = key === "chat";
            const choice = isChat ? chat.find((item) => item.value === settings.chatModel)!
              : images.find((item) => item.value === settings.imageModel)!;
            const Icon = isChat ? MessageSquareText : Image;
            const issue = warning(choice);
            return (
              <Button key={key} type="button" variant="ghost" disabled={disabled}
                ref={(el) => { rows.current[key] = el; }}
                onClick={() => navigate(key)}
                className="h-auto min-h-13 w-full cursor-pointer gap-2 rounded-lg px-2 py-1.5 text-left whitespace-normal">
                <Icon aria-hidden="true" className="text-muted-foreground" />
                <span className="grid min-w-0 flex-1 gap-0.5">
                  {quotaNames[key]}
                  <span className="text-[11px] font-normal text-muted-foreground">{choice.label}</span>
                  {issue && <span className="text-[11px] text-primary">{issue}</span>}
                </span>
                <span className="flex max-w-32 items-center gap-1.5 text-[11.5px]">
                  <ProviderIcon provider={choice.provider} />{accounts[choice.provider]}
                </span>
                <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </Button>
            );
          })}
        </>
      )}
      {bucket && sub && connectedPersonalProvider(connections) && (
        <p className="mt-1 border-t px-2 pt-2 pb-1 text-[11.5px] leading-4 text-pretty text-muted-foreground">
          Avec une clé ou un compte personnel, le fournisseur facture les appels directement. Votre quota Trame reste inchangé.
        </p>
      )}
    </div>
  );
}

function ModelList<T extends string>({ choices, value, remaining, disabled, warning, select }: {
  choices: ModelChoice<T>[];
  value: T;
  remaining?: number;
  disabled: boolean;
  warning: (item: ModelChoice<T>) => string | undefined;
  select: (model: T) => void;
}) {
  return choices.map((choice, index) => {
    const { provider } = choice;
    const issue = warning(choice);
    const group = provider === "trame" ? "Abonnement Trame" : provider === "openrouter"
      ? "Compte personnel OpenRouter" : "Clé personnelle " + providerNames[provider];
    return (
      <Fragment key={choice.value}>
        {provider !== choices[index - 1]?.provider && (
          <h3 className="flex items-center gap-1.5 border-t px-2 pt-3 pb-1 font-semibold first:border-0 first:pt-1">
            <ProviderIcon provider={provider} />{group}
            {provider === "trame" && remaining !== undefined &&
              <span className="ml-auto font-normal tabular-nums text-muted-foreground">{percent(remaining)} restants</span>}
          </h3>
        )}
        <Button type="button" variant="ghost" aria-pressed={choice.value === value}
          aria-label={[choice.label, group, issue].filter(Boolean).join(" · ")}
          disabled={disabled || !!issue} onClick={() => select(choice.value)}
          className="h-auto min-h-10 w-full cursor-pointer justify-start gap-2 rounded-lg py-2 pr-2 pl-7 text-left whitespace-normal aria-pressed:bg-muted">
          <span className="flex-1">{choice.label}</span>
          {issue && <span className="text-[11px]">{issue}</span>}
          {choice.value === value && <Check aria-hidden="true" />}
        </Button>
      </Fragment>
    );
  });
}
