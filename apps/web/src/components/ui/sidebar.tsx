import { PanelLeft, PanelLeftClose } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ComponentProps } from "react";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Dialog, DialogContent, DialogTitle } from "./dialog";

// Variante offcanvas de la Sidebar shadcn/ui (Base), avec le Dialog du site sur mobile.
const mobileQuery = "(max-width: 991px)";
const preference = "trame:studio:sidebar";

function subscribe(change: () => void) {
  const media = window.matchMedia?.(mobileQuery);
  media?.addEventListener("change", change);
  return () => media?.removeEventListener("change", change);
}

function useSidebarState() {
  const isMobile = useSyncExternalStore(subscribe, () => window.matchMedia?.(mobileQuery).matches ?? false, () => false);
  const [open, setOpen] = useState(() => readLocalValue(preference) !== "closed");
  const [openMobile, setOpenMobile] = useState(false);
  const toggleSidebar = useCallback(() => {
    if (isMobile) return setOpenMobile(value => !value);
    writeLocalValue(preference, open ? "closed" : "open");
    setOpen(!open);
  }, [open, isMobile]);

  useEffect(() => {
    if (!isMobile) setOpenMobile(false);
  }, [isMobile]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key?.toLowerCase() !== "b" || !(event.metaKey || event.ctrlKey) || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, [contenteditable], [data-slot=dialog-content], [role=alertdialog]")) return;
      event.preventDefault();
      toggleSidebar();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [toggleSidebar]);

  return { open, isMobile, openMobile, setOpenMobile, toggleSidebar };
}

const SidebarContext = createContext<ReturnType<typeof useSidebarState> | null>(null);

export function useSidebar() {
  const sidebar = useContext(SidebarContext);
  if (!sidebar) throw new Error("SidebarProvider manquant.");
  return sidebar;
}

export function SidebarProvider({ children }: ComponentProps<"div">) {
  const state = useSidebarState();
  return <SidebarContext value={state}>{children}</SidebarContext>;
}

export function Sidebar({ children, className, ...props }: ComponentProps<"aside">) {
  const { open, isMobile, openMobile, setOpenMobile } = useSidebar();
  const classes = cn("flex min-h-0 shrink-0 flex-col bg-muted dark:bg-card", className);
  if (isMobile) return (
    <Dialog open={openMobile} onOpenChange={setOpenMobile}>
      <DialogContent showCloseButton={false}
        className="inset-y-0 left-0 h-dvh w-[min(19rem,90vw)] max-w-none translate-none gap-0 p-0 text-base sm:max-w-none">
        <DialogTitle className="sr-only">{props["aria-label"]}</DialogTitle>
        <aside data-slot="sidebar" className={classes} {...props}>{children}</aside>
      </DialogContent>
    </Dialog>
  );
  return (
    <aside data-slot="sidebar" data-state={open ? "expanded" : "collapsed"} inert={!open}
      className={cn(classes, "w-64 overflow-hidden border-r motion-safe:transition-[width] xl:w-[17rem]",
        !open && "w-0 border-0 xl:w-0")} {...props}>
      <div className="flex h-full w-64 flex-col xl:w-[17rem]">{children}</div>
    </aside>
  );
}

export function SidebarTrigger({ className }: { className?: string }) {
  const { open, isMobile, openMobile, toggleSidebar } = useSidebar();
  const expanded = isMobile ? openMobile : open;
  const Icon = expanded ? PanelLeftClose : PanelLeft;
  const label = expanded ? "Masquer les projets" : "Afficher les projets";
  return (
    <Button type="button" variant="ghost" size="icon" aria-label={label} title={label + " (Ctrl / ⌘ B)"}
      aria-expanded={expanded} aria-keyshortcuts="Meta+B Control+B" onClick={toggleSidebar}
      className={cn("rounded-lg text-muted-foreground hover:bg-foreground/5 hover:text-foreground", className)}>
      <Icon className="size-[17px]" />
    </Button>
  );
}

export function SidebarContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="sidebar-content" className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)} {...props} />;
}
