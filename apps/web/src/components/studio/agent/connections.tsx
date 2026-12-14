import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Info } from "lucide-react";
import type { AgentProvider, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { ProviderKeyForm } from "@/components/provider-key-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconButton } from "../studio-controls";
import { directProviders, ProviderRowContent, providerRowClass } from "./provider-row";
import type { OpenConnections } from "./types";

export function AgentConnections({ connections, provider, close }: {
  connections: ProviderConnections;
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
      <div className="studio-scroll-area min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-4">
        <p className="flex items-start gap-2 text-xs leading-5 text-pretty text-muted-foreground">
          <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
          <span>Gemini et OpenAI facturent les appels sur le compte associé à votre clé API.</span>
        </p>
        <ul className="divide-y rounded-lg border bg-card">
          {directProviders.map((name) => {
            const formId = `${titleId}-${name}`;
            const open = expanded === name;
            return (
              <li key={name}>
                <Button
                  type="button"
                  variant="ghost"
                  className={providerRowClass}
                  aria-expanded={open}
                  aria-controls={formId}
                  onClick={() => setExpanded(open ? undefined : name)}
                >
                  <ProviderRowContent provider={name} detail={connections[name] ? "Clé enregistrée" : "À connecter"} />
                </Button>
                <div id={formId} hidden={!open} className="border-t p-3">
                  <ProviderKeyForm provider={name} connected={connections[name]} compact />
                </div>
              </li>
            );
          })}
          <li>
            <Link
              to="/settings"
              search={{ section: "security" }}
              className={buttonVariants({ variant: "ghost", className: providerRowClass })}
            >
              <ProviderRowContent provider="openrouter" detail="Gérer dans les paramètres" />
            </Link>
          </li>
        </ul>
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
