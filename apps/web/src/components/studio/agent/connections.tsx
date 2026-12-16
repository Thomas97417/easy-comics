import { useEffect, useId, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { ProviderKeyPreviews } from "@my-better-t-app/backend/agent/key-preview";
import type { AgentProvider, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { ProviderKeyPanels } from "@/components/agent-access/provider-key-panels";
import { ProviderPanelContent, providerPanelAction } from "@/components/agent-access/provider-panel";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconButton } from "../studio-controls";
import { SubscriptionLink } from "./subscription-access";
import type { OpenConnections } from "./types";

export function AgentConnections({ connections, keyPreviews, provider, close }: {
  connections: ProviderConnections;
  keyPreviews?: ProviderKeyPreviews;
  provider?: DirectProvider;
  close: () => void;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);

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
        <div className="grid gap-2.5 pe-0.5">
          <SubscriptionLink featured />
          <ProviderKeyPanels connections={connections} keyPreviews={keyPreviews} initialProvider={provider} />
          <div className="agent-provider-frame" data-provider="openrouter">
            <Link
              to="/settings"
              search={{ section: "security" }}
              className={buttonVariants({ variant: "ghost", className: providerPanelAction })}
            >
              <ProviderPanelContent provider="openrouter" detail="Gérer dans les paramètres" />
            </Link>
          </div>
        </div>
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
  if (provider === "trame") return <SubscriptionLink />;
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
