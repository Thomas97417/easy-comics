import { Columns2, type LucideIcon } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";
import { PageNavigation } from "../../page-preview";
import { ZoomControls } from "../../zoom-controls";
import { ComparisonPane, type ComparisonSide } from "./comparison-pane";
import { useComparisonScroll } from "./use-comparison-scroll";

type Side = ComparisonSide & { icon: LucideIcon };
type Props = {
  title: string;
  description: string;
  left: Side;
  right: Side;
  count: number;
  webtoon?: boolean;
  initialIndex?: number;
  busy?: boolean;
  children?: ReactNode;
};

export function ComparisonContent({
  title, description, left, right, count, webtoon, initialIndex = 0, busy, children,
}: Props) {
  const [mode, setMode] = useState<"left" | "both" | "right">("both");
  const [zoom, setZoom] = useState(100);
  const [selected, setSelected] = useState(initialIndex);
  const index = webtoon ? 0 : clamp(selected, 0, Math.max(0, count - 1));
  const viewport = useComparisonScroll(!!webtoon);
  const modes = [
    { id: "left", label: left.label, icon: left.icon },
    { id: "both", label: "Côte à côte", icon: Columns2 },
    { id: "right", label: right.label, icon: right.icon },
  ] as const;

  function onKeyDown(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    if (["+", "=", "-", "0"].includes(event.key)) {
      event.preventDefault();
      setZoom(event.key === "0" ? 100 : clamp(zoom + (event.key === "-" ? -25 : 25), 50, 300));
    }
  }

  return (
    <DialogContent onKeyDown={onKeyDown} showCloseButton={!busy} className={cn(
      "h-[94dvh] max-w-[96vw] grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)_auto_auto]",
      "gap-0 overflow-hidden rounded-lg border p-0 ring-0 sm:max-w-[min(96vw,1440px)]",
      "[&>[data-slot=dialog-close]]:top-4 [&>[data-slot=dialog-close]]:right-2 [&>[data-slot=dialog-close]]:size-9",
    )}>
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 border-b py-3 pr-12 pl-3 sm:gap-x-4 sm:pl-6">
        <DialogTitle className="comic-type text-xl leading-tight sm:text-2xl">{title}</DialogTitle>
        <DialogDescription title={description} className="col-span-2 truncate text-xs sm:col-span-1 sm:text-sm">
          {description}
        </DialogDescription>
        <div className="col-start-2 row-start-1 rounded-lg border bg-background sm:row-[1/3]">
          <ZoomControls zoom={zoom} changeZoom={setZoom} />
        </div>
      </header>
      <div role="group" aria-label="Affichage" className="grid grid-cols-[1fr_auto_1fr] items-center justify-items-center gap-1 border-b p-2">
        {modes.map(({ id, label, icon: Icon }) => (
          <Button key={id} aria-pressed={mode === id} aria-label={label} title={label}
            variant={mode === id ? "secondary" : "ghost"} onClick={() => setMode(id)}
            className="h-9 rounded-md px-2 sm:px-4">
            <Icon className={id !== "both" ? "hidden sm:block" : undefined} />
            <span className={id === "both" ? "hidden sm:inline" : undefined}>{label}</span>
          </Button>
        ))}
      </div>
      <div className={cn("grid min-h-0 grid-rows-1 gap-px bg-border", mode === "both" ? "grid-cols-2" : "grid-cols-1")}>
        {mode !== "right" && <ComparisonPane {...left} index={index} zoom={zoom} viewport={viewport} />}
        {mode !== "left" && <ComparisonPane {...right} index={index} zoom={zoom} viewport={viewport} />}
      </div>
      {!webtoon && <PageNavigation index={index} count={count} setIndex={setSelected} />}
      {children}
    </DialogContent>
  );
}
