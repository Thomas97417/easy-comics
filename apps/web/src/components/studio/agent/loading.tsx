import { LoaderCircle } from "lucide-react";

export function AgentLoading() {
  return (
    <div role="status" className="flex items-center gap-2 px-4 py-5 text-[13px] text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 shrink-0 text-primary motion-safe:animate-spin" />
      Ouverture de l’agent…
    </div>
  );
}
