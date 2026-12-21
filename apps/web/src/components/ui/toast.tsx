import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { Check, Info, LoaderCircle, OctagonX, TriangleAlert, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import "./toast.css";

type Position = "bottom-left" | "bottom-right";
type ToastData = { position?: Position; icon?: ReactNode };

const statuses = {
  success: { Icon: Check, color: "bg-emerald-300" },
  info: { Icon: Info, color: "bg-brand" },
  warning: { Icon: TriangleAlert, color: "bg-amber-300" },
  error: { Icon: OctagonX, color: "bg-destructive text-destructive-foreground dark:text-brand-foreground" },
  loading: { Icon: LoaderCircle, color: "bg-muted text-foreground" },
};

const manager = ToastPrimitive.createToastManager<ToastData>();

function message(type: keyof typeof statuses) {
  return (title: string, description?: string) =>
    manager.add({ type, title, description, priority: type === "error" ? "high" : "low" });
}

export const toast = {
  ...manager,
  success: message("success"),
  info: message("info"),
  warning: message("warning"),
  error: message("error"),
};

function ToastIcon({ type }: { type?: string }) {
  if (!type || !Object.hasOwn(statuses, type)) return null;
  const { Icon, color } = statuses[type as keyof typeof statuses];
  return (
    <span
      data-slot="toast-icon"
      aria-hidden="true"
      className={cn(
        "grid size-8 shrink-0 -skew-x-[9deg] place-items-center rounded-md border-2 border-brand-foreground",
        "text-brand-foreground shadow-[2px_2px_0_var(--brand-foreground)] dark:border-black dark:shadow-black",
        color,
      )}
    >
      <Icon strokeWidth={2.5} className={cn("size-[18px] skew-x-[9deg]", type === "loading" && "motion-safe:animate-spin")} />
    </span>
  );
}

function Toast({ item }: { item: ToastPrimitive.Root.ToastObject<ToastData> }) {
  return (
    <ToastPrimitive.Root
      toast={item}
      data-slot="toast"
      swipeDirection={["left", "right", "down"]}
      className={cn(
        "pointer-events-auto absolute bottom-0 w-full origin-bottom rounded-xl border-2 border-brand-foreground",
        "bg-popover text-popover-foreground shadow-[4px_4px_0_var(--brand-foreground)] dark:border-black dark:shadow-black",
        "outline-none select-none focus-visible:ring-2 focus-visible:ring-ring data-limited:pointer-events-none",
      )}
    >
      <ToastPrimitive.Content
        data-slot="toast-content"
        className={cn(
          "print-panel flex h-full items-center gap-3 overflow-hidden rounded-[inherit] py-3 pr-2.5 pl-4",
          item.actionProps && "max-[400px]:items-start",
          "data-behind:opacity-0 data-expanded:opacity-100 motion-safe:transition-opacity",
        )}
      >
        {item.data?.icon ?? <ToastIcon type={item.type} />}
        <div className="flex min-w-0 flex-1 items-center gap-2 max-[400px]:flex-col max-[400px]:items-start">
          <div className="min-w-0 flex-1 space-y-0.5 wrap-anywhere">
            <ToastPrimitive.Title data-slot="toast-title" className="text-sm leading-5 font-bold text-pretty" />
            <ToastPrimitive.Description data-slot="toast-description" className="text-[13px] leading-5 text-muted-foreground" />
          </div>
          <ToastPrimitive.Action
            data-slot="toast-action"
            render={<Button variant="secondary" size="sm" className="h-8 rounded-md font-semibold" />}
            onClick={() => toast.close(item.id)}
          />
        </div>
        <ToastPrimitive.Close
          data-slot="toast-close"
          aria-label="Fermer la notification"
          render={<Button variant="ghost" size="icon" className="rounded-md text-muted-foreground hover:text-foreground" />}
        >
          <X aria-hidden="true" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  );
}

function ToastViewport({ position }: { position: Position }) {
  const { toasts } = ToastPrimitive.useToastManager<ToastData>();
  const placement = toasts[0]?.data?.position ?? position;

  return (
    <ToastPrimitive.Viewport
      data-slot="toast-viewport"
      data-position={placement}
      className={cn(
        "pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-60 mx-auto max-w-sm outline-none",
        "sm:bottom-6 sm:mx-0 sm:w-full",
        placement === "bottom-left" ? "sm:right-auto sm:left-6" : "sm:right-6 sm:left-auto",
      )}
    >
      {toasts.map((item) => <Toast key={item.id} item={item} />)}
    </ToastPrimitive.Viewport>
  );
}

export function Toaster({ position = "bottom-right" }: { position?: Position }) {
  return (
    <ToastPrimitive.Provider toastManager={manager}>
      <ToastPrimitive.Portal data-slot="toast-portal">
        <ToastViewport position={position} />
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
