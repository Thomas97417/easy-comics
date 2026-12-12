import { SlidersHorizontal, Sparkles, X } from "lucide-react";
import { lazy, Suspense, useState, type ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { PropertiesPanel } from "../properties-panel";
import { IconButton } from "../studio-controls";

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
        "absolute inset-y-0 right-0 z-30 min-h-0 min-w-0 flex-col border-l bg-background shadow-lg lg:static lg:z-auto lg:flex lg:w-auto lg:shadow-none",
        agent ? "w-[min(100%,360px)]" : "w-68",
        open ? "flex" : "hidden",
      )}
    >
      <div className="flex h-[54px] shrink-0 items-center gap-1 px-3">
        <div
          className="flex min-w-0 flex-1 gap-1 rounded-[10px] bg-muted p-1"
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
                className="flex h-7 flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-1 text-[12px] font-semibold text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs"
              >
                <Icon className={cn("size-3.5", mode && "text-primary")} />
                {mode ? "Agent IA" : "Propriétés"}
              </button>
            );
          })}
        </div>
        <IconButton label="Fermer le panneau de droite" className="lg:hidden" onClick={onClose}>
          <X />
        </IconButton>
      </div>
      {!agent && <PropertiesPanel {...props} />}
      {(agent || started) && (
        <div className={cn("min-h-0 flex-1 flex-col", agent ? "flex" : "hidden")}>
          <Suspense
            fallback={
              <p role="status" className="p-4 text-xs">
                Chargement de l’agent…
              </p>
            }
          >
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
