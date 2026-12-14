import { useId, useState } from "react";
import type { ProviderKeyPreviews } from "@my-better-t-app/backend/agent/key-preview";
import type { DirectProvider } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ProviderKeyForm } from "./provider-key-form";
import { ProviderKeyPreviewText } from "./provider-key-preview";
import { directProviders, ProviderPanelContent, providerPanelAction } from "./provider-panel";

type Props = {
  connections: Record<DirectProvider, boolean>;
  keyPreviews?: ProviderKeyPreviews;
  initialProvider?: DirectProvider;
  multiple?: boolean;
  showSavedKeyInInput?: boolean;
  className?: string;
};

export function ProviderKeyPanels({
  connections, keyPreviews, initialProvider, multiple = false, showSavedKeyInInput = false, className,
}: Props) {
  const id = useId();
  const [expanded, setExpanded] = useState<DirectProvider[]>(initialProvider ? [initialProvider] : []);

  function toggle(provider: DirectProvider) {
    setExpanded((current) => {
      if (current.includes(provider)) return current.filter((name) => name !== provider);
      return multiple ? [...current, provider] : [provider];
    });
  }

  return (
    <ul className={cn("grid items-start gap-2.5", className)} aria-label="Fournisseurs avec clé API">
      {directProviders.map((provider) => {
        const formId = `${id}-${provider}`;
        const open = expanded.includes(provider);
        const connected = connections[provider];
        const savedPreview = keyPreviews?.[provider];
        const status = connected ? "Clé enregistrée" : "À connecter";
        const showPreviewInHeader = connected && savedPreview && !(open && showSavedKeyInInput);

        return (
          <li key={provider} className="agent-provider-frame min-w-0" data-provider={provider}>
            <Button
              type="button"
              variant="ghost"
              className={providerPanelAction}
              aria-expanded={open}
              aria-controls={formId}
              onClick={() => toggle(provider)}
            >
              <ProviderPanelContent
                provider={provider}
                detail={showPreviewInHeader ? (
                  <>
                    <span className="sr-only">{status} </span>
                    <ProviderKeyPreviewText preview={savedPreview} />
                  </>
                ) : status}
              />
            </Button>
            <div id={formId} hidden={!open} className="border-t border-[var(--panel-ink)] bg-card p-3">
              <ProviderKeyForm
                provider={provider}
                connected={connected}
                savedPreview={savedPreview}
                showSavedKeyInInput={showSavedKeyInInput}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
