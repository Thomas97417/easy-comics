import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useAction, useMutation } from "convex/react";
import { ArrowUpRight, LoaderCircle, PencilLine } from "lucide-react";
import { needsProviderKeyPreview, type ProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";
import { providerNames, type DirectProvider } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";
import { ProviderKeyInput } from "./provider-key-input";
import { ProviderKeyPreviewText } from "./provider-key-preview";

const keyPages = {
  gemini: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/api-keys",
};

export function ProviderKeyForm({ provider, connected, savedPreview }: {
  provider: DirectProvider;
  connected: boolean;
  savedPreview?: ProviderKeyPreview | null;
}) {
  const [apiKey, setApiKey] = useState("");
  const [replacing, setReplacing] = useState(false);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const focusSavedKey = useRef(false);
  const save = useAction(api.agent.providerKeys.save);
  const ensurePreview = useAction(api.agent.providerKeys.ensurePreview);
  const disconnect = useMutation(api.agent.keys.disconnectDirect);
  const name = providerNames[provider];
  const inputId = useId();
  const showEditor = !connected || replacing;

  useEffect(() => {
    if (connected && needsProviderKeyPreview(savedPreview)) {
      void ensurePreview({ provider }).catch(() => undefined);
    }
  }, [connected, ensurePreview, provider, savedPreview]);

  function cancelReplacement() {
    focusSavedKey.current = true;
    setApiKey("");
    setReplacing(false);
  }

  async function saveKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!showEditor || busy || !apiKey.trim()) return;
    const form = event.currentTarget;
    setBusy("save");
    try {
      await save({ provider, apiKey });
      const { activeElement, body } = form.ownerDocument;
      focusSavedKey.current = activeElement === body || form.contains(activeElement);
      setApiKey("");
      setReplacing(false);
      toast.success(`Clé ${name} enregistrée.`);
    } catch (error) {
      toast.error(comicActionMessage(error, `Impossible d’enregistrer la clé ${name}.`));
    } finally {
      setBusy(null);
    }
  }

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
      onSubmit={saveKey}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !connected || !replacing || busy) return;
        event.preventDefault();
        cancelReplacement();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        {showEditor ? (
          <Label htmlFor={inputId} className="font-semibold">
            {connected ? "Nouvelle clé API" : "Clé API"}<span className="sr-only"> {name}</span>
          </Label>
        ) : <span className="text-xs font-semibold">Clé API</span>}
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
      {showEditor ? (
        <>
          <ProviderKeyInput
            provider={provider}
            id={inputId}
            value={apiKey}
            savedPreview={connected ? savedPreview : undefined}
            onChange={setApiKey}
            disabled={!!busy}
            autoFocus={connected && replacing}
            placeholder={connected ? "Collez votre nouvelle clé API" : "Collez votre clé API"}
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
                variant="ghost"
                className="rounded-md text-muted-foreground"
                disabled={!!busy}
                onClick={cancelReplacement}
              >
                Annuler
              </Button>
            )}
          </div>
        </>
      ) : (
        <>
          <Button
            ref={(button) => {
              if (!button || !focusSavedKey.current) return;
              focusSavedKey.current = false;
              button.focus({ preventScroll: true });
            }}
            type="button"
            variant="outline"
            size="lg"
            className="w-full min-w-0 justify-between gap-2 rounded-md bg-muted/40 px-2.5 text-left hover:bg-[var(--panel-paper)] dark:hover:bg-[var(--panel-paper)]"
            aria-label={`Remplacer la clé ${name}${savedPreview ? ` se terminant par ${savedPreview.suffix}` : ""}`}
            disabled={!!busy}
            onClick={() => setReplacing(true)}
          >
            <span className="min-w-0 flex-1">
              {savedPreview ? <ProviderKeyPreviewText preview={savedPreview} /> : "Clé enregistrée"}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold">
              <PencilLine aria-hidden="true" className="size-3.5" />
              Remplacer
            </span>
          </Button>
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
        </>
      )}
    </form>
  );
}
