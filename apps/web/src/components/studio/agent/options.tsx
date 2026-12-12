import { useState } from "react";
import { useMutation } from "convex/react";
import { Link } from "@tanstack/react-router";
import { BookUser, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { chatModels, imageModels, type AgentOptions } from "@my-better-t-app/backend/agent/commands";
import { ChoiceField } from "../inspector-fields";
import { IconButton } from "../studio-controls";

const choices = <T extends string>(models: Record<T, string>) =>
  (Object.keys(models) as T[]).map((value) => ({ value, name: models[value] }));

export function Options({
  draftKey,
  settings,
  openCards,
  count,
  active,
}: {
  draftKey: string;
  settings: AgentOptions;
  openCards: () => void;
  count: number;
  active: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const configure = useMutation(api.agent.studio.configure);
  function change(patch: Partial<AgentOptions>) {
    void configure({ draftKey, settings: { ...settings, ...patch } }).catch(() =>
      toast.error("Réglages indisponibles."),
    );
  }
  return (
    <div className="shrink-0 border-b px-3 pb-2">
      <div className="flex items-center gap-1">
        <div className="flex w-22 shrink-0">
          <ChoiceField
            label="Mode d’application"
            disabled={active}
            value={settings.direct ? "direct" : "preview"}
            onSelect={(mode) => change({ direct: mode === "direct" })}
            options={[
              { value: "preview", name: "Aperçu" },
              { value: "direct", name: "Direct" },
            ]}
          />
        </div>
        <button
          type="button"
          className="ml-auto flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg px-1 py-1 text-left text-[11px] leading-4 font-medium hover:bg-muted"
          onClick={openCards}
        >
          <BookUser className="size-3.5 shrink-0 text-primary" />
          <span>Personnages et style</span>
          {count || ""}
        </button>
        <IconButton
          label="Modèles et réglages"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <Settings2 />
        </IconButton>
      </div>
      {expanded && (
        <div className="mt-2 grid gap-2 text-xs">
          <p className="text-[11px] leading-4 text-muted-foreground">
            {settings.direct
              ? "Le résultat sera appliqué dans cet atelier si le projet reste inchangé."
              : "Examinez le résultat sur le canevas avant de l’appliquer."}{" "}
            Vous validerez toujours les illustrations avant leur génération.
          </p>
          <div className="grid gap-1">
            <span>Conversation</span>
            <ChoiceField
              label="Modèle de conversation"
              disabled={active}
              value={settings.chatModel}
              options={choices(chatModels)}
              onSelect={(chatModel) => change({ chatModel })}
            />
          </div>
          <div className="grid gap-1">
            <span>Illustration</span>
            <ChoiceField
              label="Modèle d’illustration"
              disabled={active}
              value={settings.imageModel}
              options={choices(imageModels)}
              onSelect={(imageModel) => change({ imageModel })}
            />
          </div>
          <Link to="/settings" search={{ section: "security" }} className="text-primary underline">
            Gérer OpenRouter
          </Link>
        </div>
      )}
    </div>
  );
}
