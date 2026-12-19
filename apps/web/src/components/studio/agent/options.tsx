import type { Ref } from "react";
import { BookOpen, BookOpenCheck } from "lucide-react";
import type { AgentOptions, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { ModelMenu } from "./model-menu";
import { ActionTooltip } from "./action-tooltip";
import { ApplicationMode } from "./application-mode";
import type { OpenConnections } from "./types";
import type { useAgentSettings } from "./use-agent-settings";

export function Options({
  change,
  settings,
  connected,
  connections,
  openConnections,
  toggleReferences,
  referencesId,
  referencesOpen,
  referencesTrigger,
  activeCount,
  memoryPages,
  disabled,
}: {
  change: ReturnType<typeof useAgentSettings>;
  settings: AgentOptions;
  connected: boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
  toggleReferences: () => void;
  referencesId: string;
  referencesOpen: boolean;
  referencesTrigger: Ref<HTMLButtonElement>;
  activeCount?: number;
  memoryPages?: number;
  disabled: boolean;
}) {
  const active = memoryPages !== undefined;
  const Book = active ? BookOpenCheck : BookOpen;
  const memory = active
    ? "Mémoire narrative activée · " + (memoryPages ? comicPages(memoryPages) : "Aucune page à inclure")
    : "Mémoire narrative désactivée";
  const title = activeCount === undefined ? "Références"
    : activeCount === 0 ? "Références · Aucune fiche active"
    : `Références · ${activeCount} ${activeCount === 1 ? "fiche active" : "fiches actives"}`;
  return (
    <>
      <ActionTooltip description={
        <span className="grid gap-0.5">
          <strong>{title}</strong>
          <span>{memory}</span>
          <span>Histoire et univers, personnages et styles</span>
        </span>
      }>
        <IconButton
          ref={referencesTrigger}
          label={`${title} · ${memory}`}
          title={undefined}
          aria-expanded={referencesOpen}
          aria-controls={referencesOpen ? referencesId : undefined}
          className={cn("relative", active && "bg-accent text-primary hover:bg-primary/20 aria-expanded:bg-accent aria-expanded:text-primary")}
          onClick={toggleReferences}
        >
          <Book aria-hidden="true" className="size-[18px]" />
          {!!activeCount && (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 grid size-3 place-items-center rounded-full bg-secondary text-[9px] leading-none font-semibold text-secondary-foreground ring-1 ring-background"
            >{activeCount}</span>
          )}
        </IconButton>
      </ActionTooltip>
      {connected && (
        <>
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
      )}
    </>
  );
}
