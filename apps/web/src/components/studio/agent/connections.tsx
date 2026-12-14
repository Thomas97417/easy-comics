import { useEffect, useId, useRef, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import type { AgentProvider, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { ProviderKeyForm } from "@/components/provider-key-form";
import { Button } from "@/components/ui/button";
import { IconButton } from "../studio-controls";
import type { OpenConnections } from "./types";

export function AgentConnections({ connections, provider, close }: {
  connections: ProviderConnections;
  provider?: DirectProvider;
  close: () => void;
}) {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const providers: DirectProvider[] = provider === "openai" ? ["openai", "gemini"] : ["gemini", "openai"];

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
      <div className="studio-scroll-area min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4">
        <p className="text-[13px] leading-5 text-pretty text-muted-foreground">
          Les appels Gemini et OpenAI sont facturés sur le compte API associé à votre clé.
        </p>
        <div className="divide-y rounded-md border bg-card">
          {providers.map((name) => (
            <div className="p-3" key={name}>
              <ProviderKeyForm provider={name} connected={connections[name]} />
            </div>
          ))}
        </div>
        <Link to="/settings" search={{ section: "security" }} className="text-xs font-medium text-primary underline">
          Gérer OpenRouter dans les paramètres
        </Link>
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
