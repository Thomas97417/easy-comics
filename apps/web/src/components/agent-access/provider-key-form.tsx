import { useEffect, useId, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { needsProviderKeyPreview, type ProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";
import { providerNames, type DirectProvider } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { ProviderKeyInput } from "./provider-key-input";

const keyPages = {
  gemini: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/api-keys",
};

export function ProviderKeyForm({ provider, connected, savedPreview, showSavedKeyInInput }: {
  provider: DirectProvider;
  connected: boolean;
  savedPreview?: ProviderKeyPreview | null;
  showSavedKeyInInput: boolean;
}) {
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const save = useAction(api.agent.providerKeys.save);
  const ensurePreview = useAction(api.agent.providerKeys.ensurePreview);
  const disconnect = useMutation(api.agent.keys.disconnectDirect);
  const name = providerNames[provider];
  const inputId = useId();

  useEffect(() => {
    if (connected && needsProviderKeyPreview(savedPreview)) {
      void ensurePreview({ provider }).catch(() => undefined);
    }
  }, [connected, ensurePreview, provider, savedPreview]);

  async function remove() {
    setBusy("remove");
    try {
      await disconnect({ provider });
      setApiKey("");
      toast.success(`${name} déconnecté.`);
    } catch (error) {
      toast.error(comicActionMessage(error, `Impossible de déconnecter ${name}.`));
    } finally {
      setBusy(null);
    }
  }

  return (
    <form
      aria-label={name}
      className="space-y-2.5"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy || !apiKey.trim()) return;
        setBusy("save");
        try {
          await save({ provider, apiKey });
          setApiKey("");
          toast.success(`Clé ${name} enregistrée.`);
        } catch (error) {
          toast.error(comicActionMessage(error, `Impossible d’enregistrer la clé ${name}.`));
        } finally {
          setBusy(null);
        }
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <Label htmlFor={inputId} className="font-semibold">
          Clé API<span className="sr-only"> {name}</span>
        </Label>
        <a
          className="inline-flex min-h-6 items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground hover:underline"
          href={keyPages[provider]}
          target="_blank"
          rel="noreferrer"
        >
          {connected ? "Gérer mes clés" : "Obtenir une clé"}
          <span className="sr-only"> {name}</span>
          <ArrowUpRight aria-hidden="true" className="size-3" />
        </a>
      </div>
      <ProviderKeyInput
        provider={provider}
        id={inputId}
        value={apiKey}
        savedPreview={connected && showSavedKeyInInput ? savedPreview : undefined}
        onChange={setApiKey}
        disabled={!!busy}
        placeholder="Collez votre clé API"
        className="rounded-md bg-background"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          className={cn(
            "rounded-md border-[var(--panel-ink)] bg-[var(--panel-paper)] font-semibold text-foreground",
            "hover:bg-[color-mix(in_srgb,var(--panel-paper),var(--foreground)_8%)]",
            "disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100",
          )}
          disabled={!!busy || !apiKey.trim()}
          aria-busy={busy === "save"}
        >
          {busy === "save" && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {busy === "save" ? "Enregistrement…" : connected ? "Remplacer la clé" : "Enregistrer la clé"}
        </Button>
        {connected && (
          <Button
            type="button"
            className="rounded-md font-semibold text-muted-foreground hover:text-destructive"
            variant="ghost"
            aria-label={`Supprimer la clé ${name}`}
            disabled={!!busy}
            onClick={remove}
          >
            Supprimer la clé
          </Button>
        )}
      </div>
    </form>
  );
}
