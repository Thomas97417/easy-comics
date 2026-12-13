import { useMutation } from "convex/react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Eye, Link2, SlidersHorizontal, Zap } from "lucide-react";
import { toast } from "sonner";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { chatModels, imageModels, type AgentOptions } from "@my-better-t-app/backend/agent/commands";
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

function ModelChoices<T extends string>({
  label,
  models,
  value,
  disabled,
  onSelect,
}: {
  label: string;
  models: Record<T, string>;
  value: T;
  disabled: boolean;
  onSelect: (model: T) => void;
}) {
  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">{label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup value={value} onValueChange={onSelect} disabled={disabled}>
        {(Object.keys(models) as T[]).map((model) => (
          <DropdownMenuRadioItem key={model} value={model} closeOnClick>
            {models[model]}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  );
}

export function Options({
  draftKey,
  settings,
  openCards,
  count,
  disabled,
}: {
  draftKey: string;
  settings: AgentOptions;
  openCards: () => void;
  count: number;
  disabled: boolean;
}) {
  const configure = useMutation(api.agent.studio.configure);
  const ModeIcon = settings.direct ? Zap : Eye;
  const modeName = settings.direct ? "Direct" : "Aperçu";

  function change(patch: Partial<AgentOptions>) {
    void configure({ draftKey, settings: { ...settings, ...patch } }).catch(() =>
      toast.error("Réglages indisponibles."),
    );
  }

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          disabled={disabled}
          render={<IconButton label={`Mode d’application (${modeName})`} />}
        >
          <ModeIcon aria-hidden="true" className={settings.direct ? "text-brand" : undefined} />
        </DropdownMenuTrigger>
        <StudioMenu side="top">
          <DropdownMenuRadioGroup
            aria-label="Mode d’application"
            value={settings.direct ? "direct" : "preview"}
            onValueChange={(mode) => change({ direct: mode === "direct" })}
          >
            <DropdownMenuRadioItem value="preview" closeOnClick>
              <Eye aria-hidden="true" />
              <span className="grid">
                <span className="font-semibold">Aperçu</span>
                <span className="text-[11px] text-muted-foreground">Vérifier puis appliquer</span>
              </span>
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="direct" closeOnClick>
              <Zap aria-hidden="true" />
              <span className="grid">
                <span className="font-semibold">Direct</span>
                <span className="text-[11px] text-muted-foreground">Appliquer automatiquement</span>
              </span>
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </StudioMenu>
      </DropdownMenu>
      <IconButton
        label={count ? `Références (personnages et style) · ${count}` : "Références (personnages et style)"}
        aria-haspopup="dialog"
        className="relative"
        onClick={openCards}
      >
        <BookOpen aria-hidden="true" />
        {count > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-brand ring-1 ring-background"
          />
        )}
      </IconButton>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger render={<IconButton label="Modèles et réglages" />}>
          <SlidersHorizontal aria-hidden="true" />
        </DropdownMenuTrigger>
        <StudioMenu side="top" align="center" className="min-w-58 max-w-[calc(100vw-1rem)]">
          <ModelChoices
            label="Modèle de conversation"
            models={chatModels}
            value={settings.chatModel}
            disabled={disabled}
            onSelect={(chatModel) => change({ chatModel })}
          />
          <DropdownMenuSeparator className="mx-1 my-1" />
          <ModelChoices
            label="Modèle d’illustration"
            models={imageModels}
            value={settings.imageModel}
            disabled={disabled}
            onSelect={(imageModel) => change({ imageModel })}
          />
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuItem render={<Link to="/settings" search={{ section: "security" }} />}>
            <Link2 aria-hidden="true" />
            Gérer la connexion OpenRouter
          </DropdownMenuItem>
        </StudioMenu>
      </DropdownMenu>
    </>
  );
}
