import type { Ref } from "react";
import { BookOpen } from "lucide-react";
import type { AgentOptions, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { IconButton } from "../studio-controls";
import { ModelMenu } from "./model-menu";
import { ActionTooltip } from "./action-tooltip";
import { ApplicationMode } from "./application-mode";
import type { OpenConnections } from "./types";
import type { useAgentSettings } from "./use-agent-settings";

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
  return (
    <>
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
      <ModelMenu
        settings={settings}
        change={change}
        connections={connections}
        openConnections={openConnections}
        disabled={disabled}
      />
      <ApplicationMode direct={settings.direct} disabled={disabled} onChange={(direct) => change({ direct })}
        director={settings.director} setDirector={(director) => change({ director })} />
    </>
  );
}
