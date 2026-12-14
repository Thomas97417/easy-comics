import { useState } from "react";
import { useAction, useMutation } from "convex/react";
import { toast } from "sonner";
import { providerNames, type DirectProvider } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { comicActionMessage } from "@/lib/comic/cloud";
import { SettingsRow, SettingsSave, settingsAction } from "./settings-card";

const keyPages = {
  gemini: "https://aistudio.google.com/apikey",
  openai: "https://platform.openai.com/api-keys",
};

export function ProviderKeyRow({ provider, connected }: { provider: DirectProvider; connected: boolean }) {
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const save = useAction(api.agent.providerKeys.save);
  const disconnect = useMutation(api.agent.keys.disconnectDirect);
  const name = providerNames[provider];
  const inputId = `settings-${provider}-api-key`;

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
    <SettingsRow title={name} description="Les appels directs sont facturés sur le compte API associé à votre clé.">
      <form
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
        <Label htmlFor={inputId}>Clé API {name}</Label>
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
          className="h-9 text-sm"
        />
        <div className="flex flex-wrap gap-2">
          <SettingsSave busy={busy === "save"} disabled={!!busy || !apiKey.trim()}>
            {connected ? "Remplacer la clé" : "Enregistrer la clé"}
          </SettingsSave>
          {connected && (
            <Button type="button" className={settingsAction} variant="outline" disabled={!!busy} onClick={remove}>
              Supprimer la clé {name}
            </Button>
          )}
        </div>
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {connected && <span role="status">Clé enregistrée</span>}
          <a className="underline" href={keyPages[provider]} target="_blank" rel="noreferrer">
            Gérer les clés {name}
          </a>
        </p>
      </form>
    </SettingsRow>
  );
}
