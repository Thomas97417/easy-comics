import { Aperture, ChevronRight, Route, Sparkles } from "lucide-react";
import { providerNames, type AgentProvider, type DirectProvider } from "@my-better-t-app/backend/agent/models";

export const directProviders = ["gemini", "openai"] as const satisfies readonly DirectProvider[];

const providerIcons = { gemini: Sparkles, openai: Aperture, openrouter: Route };

export const providerRowClass = "group h-auto w-full justify-start gap-2.5 rounded-md p-2.5 text-left whitespace-normal focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export function ProviderRowContent({ provider, detail }: { provider: AgentProvider; detail?: string }) {
  const Icon = providerIcons[provider];

  return (
    <>
      <span className="grid size-8 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground group-aria-expanded:border-transparent group-aria-expanded:bg-accent group-aria-expanded:text-accent-foreground">
        <Icon aria-hidden="true" className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] leading-5 font-semibold">{providerNames[provider]}</span>
        {detail && <span className="block text-[11px] leading-4 text-muted-foreground">{detail}</span>}
      </span>
      <ChevronRight
        aria-hidden="true"
        className="size-3.5 text-muted-foreground motion-safe:transition-transform group-aria-expanded:rotate-90"
      />
    </>
  );
}
