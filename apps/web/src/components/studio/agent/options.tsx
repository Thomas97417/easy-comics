import { useMutation } from "convex/react";
import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { chatModels, imageModels, type AgentOptions } from "@my-better-t-app/backend/agent/commands";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { ChoiceField } from "../inspector-fields";
import { IconButton } from "../studio-controls";

const choices = <T extends string>(models: Record<T, string>) =>
  (Object.keys(models) as T[]).map((value) => ({ value, name: models[value] }));

const modes = [
  { value: "preview", name: "Aperçu" },
  { value: "direct", name: "Direct" },
] as const;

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
  const configure = useMutation(api.agent.studio.configure);
  function change(patch: Partial<AgentOptions>) {
    void configure({ draftKey, settings: { ...settings, ...patch } }).catch(() =>
      toast.error("Réglages indisponibles."),
    );
  }
  return (
    <div className="flex shrink-0 items-center gap-1 border-b px-3 py-2">
      <div className="flex w-22 shrink-0">
        <ChoiceField
          label="Mode d’application"
          disabled={active}
          value={settings.direct ? "direct" : "preview"}
          onSelect={(mode) => change({ direct: mode === "direct" })}
          options={modes}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        className="ml-auto min-w-0 shrink cursor-pointer rounded-lg px-2 text-muted-foreground"
        title="Personnages et style"
        onClick={openCards}
      >
        <BookOpen aria-hidden="true" className="size-3.5" />
        <span className="truncate">Références</span>
        {count > 0 && <span className="tabular-nums">{count}</span>}
      </Button>
      <Dialog>
        <DialogTrigger render={<IconButton label="Modèles et réglages" className="shrink-0" />}>
          <SlidersHorizontal aria-hidden="true" />
        </DialogTrigger>
        <DialogContent className="studio-theme max-h-[85dvh] gap-0 overflow-y-auto rounded-xl p-0 sm:max-w-sm">
          <DialogHeader className="gap-1.5 border-b px-5 pt-4 pr-11 pb-4">
            <DialogTitle className="text-base font-semibold">Réglages de l’agent</DialogTitle>
            <DialogDescription>
              {settings.direct
                ? "En mode Direct, les résultats s’appliquent si le projet est resté inchangé."
                : "En mode Aperçu, vous examinez le résultat sur le canevas avant de l’appliquer."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 px-5 py-4">
            <div className="grid gap-1">
              <span className="font-medium">Modèle de conversation</span>
              <ChoiceField
                label="Modèle de conversation"
                disabled={active}
                value={settings.chatModel}
                options={choices(chatModels)}
                onSelect={(chatModel) => change({ chatModel })}
              />
            </div>
            <div className="grid gap-1">
              <span className="font-medium">Modèle d’illustration</span>
              <ChoiceField
                label="Modèle d’illustration"
                disabled={active}
                value={settings.imageModel}
                options={choices(imageModels)}
                onSelect={(imageModel) => change({ imageModel })}
              />
            </div>
          </div>
          <Link
            to="/settings"
            search={{ section: "security" }}
            className="flex items-center justify-between gap-2 border-t px-5 py-3 font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            Gérer la connexion OpenRouter
            <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
          </Link>
        </DialogContent>
      </Dialog>
    </div>
  );
}
