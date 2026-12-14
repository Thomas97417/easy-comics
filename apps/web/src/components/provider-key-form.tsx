import { useId, useState } from "react";
import { useAction, useMutation } from "convex/react";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { providerNames, type DirectProvider } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comicActionMessage } from "@/lib/comic/cloud";
import { cn } from "@/lib/utils";

const keyPages = {
  gemini: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/api-keys",
};

export function ProviderKeyForm({ provider, connected, actionClassName, compact = false }: {
  provider: DirectProvider;
  connected: boolean;
  actionClassName?: string;
  compact?: boolean;
}) {
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const save = useAction(api.agent.providerKeys.save);
  const disconnect = useMutation(api.agent.keys.disconnectDirect);
  const name = providerNames[provider];
  const inputId = useId();
  const actionClass = cn("cursor-pointer rounded-md font-semibold", actionClassName);
  const keyLink = (
    <a
      className={compact ? "inline-flex min-h-6 items-center gap-1 rounded-sm text-xs text-muted-foreground hover:text-foreground hover:underline" : "underline"}
      href={keyPages[provider]}
      target="_blank"
      rel="noreferrer"
    >
      {compact ? (
        <>
          {connected ? "Gérer mes clés" : "Obtenir une clé"}
          <span className="sr-only"> {name}</span>
          <ArrowUpRight aria-hidden="true" className="size-3" />
        </>
      ) : `Gérer les clés ${name}`}
    </a>
  );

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
      <div className={compact ? "flex flex-wrap items-center justify-between gap-x-3 gap-y-1" : undefined}>
        <Label htmlFor={inputId} className="font-semibold">
          {compact ? <>Clé API<span className="sr-only"> {name}</span></> : `Clé API ${name}`}
        </Label>
        {compact && keyLink}
      </div>
      <Input
        id={inputId}
        type="password"
        value={apiKey}
        onChange={(event) => setApiKey(event.currentTarget.value)}
        autoComplete="off"
        spellCheck={false}
        maxLength={512}
        disabled={!!busy}
        required
        placeholder={compact ? "Collez votre clé API" : undefined}
        className={cn("h-9 text-sm", compact && "rounded-md bg-background")}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={compact ? "default" : "secondary"}
          className={cn(actionClass, compact && "disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100")}
          disabled={!!busy || !apiKey.trim()}
          aria-busy={busy === "save"}
        >
          {busy === "save" && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}
          {busy === "save" ? "Enregistrement…" : connected ? "Remplacer la clé" : "Enregistrer la clé"}
        </Button>
        {connected && (
          <Button
            type="button"
            className={cn(actionClass, compact && "text-muted-foreground hover:text-destructive")}
            variant={compact ? "ghost" : "outline"}
            aria-label={compact ? `Supprimer la clé ${name}` : undefined}
            disabled={!!busy}
            onClick={remove}
          >
            Supprimer la clé{!compact && ` ${name}`}
          </Button>
        )}
      </div>
      {!compact && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {connected && <span role="status">Clé enregistrée</span>}
          {keyLink}
        </p>
      )}
    </form>
  );
}
