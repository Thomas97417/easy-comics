import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { formatProviderKeyPreview, type ProviderKeyPreviews } from "@my-better-t-app/backend/agent/key-preview";
import type { AgentProvider, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { ProviderKeyForm } from "@/components/provider-key-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconButton } from "../studio-controls";
import { directProviders, ProviderPanelContent, providerPanelAction } from "./provider-panel";
import type { OpenConnections } from "./types";

export function AgentConnections({ connections, keyPreviews, provider, close }: {
  connections: ProviderConnections;
  keyPreviews?: ProviderKeyPreviews;
  provider?: DirectProvider;
  close: () => void;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [expanded, setExpanded] = useState<DirectProvider | undefined>(provider);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section
      aria-labelledby={titleId}
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        event.stopPropagation();
        close();
      }}
    >
      <header className="flex shrink-0 items-center gap-2 border-b bg-card px-3 py-2">
        <IconButton label="Retour à la conversation" onClick={close}>
          <ArrowLeft aria-hidden="true" />
        </IconButton>
        <h2 id={titleId} ref={heading} tabIndex={-1} className="comic-type section-title text-lg outline-none">
          Connexions IA
        </h2>
      </header>
      <div className="studio-scroll-area min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        <ul className="grid gap-2.5 pe-0.5">
          {directProviders.map((name) => {
            const formId = `${titleId}-${name}`;
            const open = expanded === name;
            const connected = connections[name];
            const savedPreview = keyPreviews?.[name];
            const status = connected ? "Clé enregistrée" : "À connecter";
            return (
              <li key={name} className="agent-provider-frame" data-provider={name}>
                <Button
                  type="button"
                  variant="ghost"
                  className={providerPanelAction}
                  aria-expanded={open}
                  aria-controls={formId}
                  onClick={() => setExpanded(open ? undefined : name)}
                >
                  <ProviderPanelContent
                    provider={name}
                    detail={connected && savedPreview ? (
                      <>
                        <span className="sr-only">{status} </span>
                        <span className="font-mono">{formatProviderKeyPreview(savedPreview)}</span>
                      </>
                    ) : status}
                  />
                </Button>
                <div id={formId} hidden={!open} className="border-t border-[var(--panel-ink)] bg-card p-3">
                  <ProviderKeyForm provider={name} connected={connected} savedPreview={savedPreview} compact />
                </div>
              </li>
            );
          })}
          <li className="agent-provider-frame" data-provider="openrouter">
            <Link
              to="/settings"
              search={{ section: "security" }}
              className={buttonVariants({ variant: "ghost", className: providerPanelAction })}
            >
              <ProviderPanelContent provider="openrouter" detail="Gérer dans les paramètres" />
            </Link>
          </li>
        </ul>
        <p className="text-xs leading-5 text-pretty text-muted-foreground">
          Gemini et OpenAI facturent les appels sur le compte associé à votre clé API.
        </p>
      </div>
    </section>
  );
}

export function ConnectProvider({ provider, openConnections, children }: {
  provider: AgentProvider;
  openConnections: OpenConnections;
  children: ReactNode;
}) {
  return provider === "openrouter" ? (
    <Link to="/settings" search={{ section: "security" }} className="block text-xs font-medium text-primary underline">
      {children}
    </Link>
  ) : (
    <Button
      type="button"
      variant="link"
      className="h-auto whitespace-normal p-0 text-left underline"
      onClick={() => openConnections(provider)}
    >
      {children}
    </Button>
  );
}
