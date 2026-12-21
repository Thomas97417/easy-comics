import { BookOpen, LayoutGrid, MessageCircleMore, PencilLine, WandSparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const visuals = {
  approval: { Icon: LayoutGrid, color: "bg-accent text-primary" },
  ready: { Icon: WandSparkles, color: "bg-violet-100 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300" },
  answered: { Icon: MessageCircleMore, color: "bg-blue-100 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300" },
  published: { Icon: BookOpen, color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300" },
  updated: { Icon: PencilLine, color: "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300" },
};

export function NotificationIcon({ type }: { type: keyof typeof visuals }) {
  const { Icon, color } = visuals[type];
  return (
    <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg border border-current/20", color)}>
      <Icon className="size-[18px]" strokeWidth={2.25} aria-hidden="true" />
    </span>
  );
}
