import { SlidersHorizontal, Sparkles, X } from "lucide-react";
import { lazy, Suspense, useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "../properties-panel";
import { IconButton } from "../studio-controls";
import { AgentLoading } from "./loading";

const AgentPanel = lazy(() => import("./panel"));

type Props = ComponentProps<typeof PropertiesPanel> & {
  agent: boolean;
  onMode: (agent: boolean) => void;
  open: boolean;
  onClose: () => void;
  canvas: HTMLDivElement | null;
  reviewing: (active: boolean) => void;
};

export function StudioSidebar({ agent, onMode, open, onClose, canvas, reviewing, ...props }: Props) {
  const [started, setStarted] = useState(false);
  return (
    <aside
      id="studio-properties"
      aria-label={agent ? "Agent IA" : "Propriétés de la sélection"}
      className={cn(
        "absolute inset-y-0 right-0 z-30 min-h-0 w-68 min-w-0 max-w-full flex-col border-l bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex h-[54px] shrink-0 items-center gap-1 border-b px-3 sm:px-4">
        <div
          className="flex h-full min-w-0 flex-1 items-stretch gap-3 sm:gap-4"
          role="group"
          aria-label="Panneau de droite"
        >
          {([false, true] as const).map((mode) => {
            const Icon = mode ? Sparkles : SlidersHorizontal;
            return (
              <button
                type="button"
                key={String(mode)}
                aria-pressed={agent === mode}
                onClick={() => {
                  if (mode) setStarted(true);
                  onMode(mode);
                }}
                className="relative flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-transparent hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-pressed:text-foreground aria-pressed:after:bg-primary"
              >
                <Icon
                  aria-hidden="true"
                  className={cn("size-3.5 shrink-0", mode === agent && "text-primary")}
                />
                {mode ? "Agent IA" : "Propriétés"}
              </button>
            );
          })}
        </div>
        <IconButton
          label="Fermer le panneau de droite"
          className="size-7 shrink-0 lg:hidden"
          onClick={onClose}
        >
          <X />
        </IconButton>
      </div>
      {!agent && <PropertiesPanel {...props} />}
      {(agent || started) && (
        <div className={cn("min-h-0 flex-1 flex-col", agent ? "flex" : "hidden")}>
          <Suspense fallback={<AgentLoading />}>
            <AgentPanel
              key={props.editor.draftKey}
              editor={props.editor}
              visible={
                agent &&
                (open || (typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches))
              }
              canvas={canvas}
              reviewing={reviewing}
              closePanel={onClose}
            />
          </Suspense>
        </div>
      )}
    </aside>
  );
}
