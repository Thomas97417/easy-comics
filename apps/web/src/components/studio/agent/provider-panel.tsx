import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { providerNames, type AgentProvider, type DirectProvider } from "@my-better-t-app/backend/agent/models";

export const directProviders = ["gemini", "openai"] as const satisfies readonly DirectProvider[];

export const providerPanelAction = [
  "agent-provider-print print-panel group h-auto w-full justify-between gap-2 rounded-[1px] px-3 py-2.5 text-left whitespace-normal",
  "hover:bg-foreground/5 dark:hover:bg-foreground/5 aria-expanded:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
].join(" ");

export function ProviderPanelContent({ provider, detail }: { provider: AgentProvider; detail?: ReactNode }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className="comic-type print-title block text-base">{providerNames[provider]}</span>
        {detail && <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">{detail}</span>}
      </span>
      <ArrowRight
        aria-hidden="true"
        className="size-4 shrink-0 motion-safe:transition-transform group-aria-expanded:rotate-90"
      />
    </>
  );
}
