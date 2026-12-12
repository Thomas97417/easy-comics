import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { comicButton } from "../comic-layout";

export const creationButton = cn(comicButton, "ink-button");
export const publishButton = cn(creationButton, "bg-(--site-red) text-white hover:bg-[#c21f1d] [a]:hover:bg-[#c21f1d]");
export const readButton = cn(creationButton, "bg-(--site-yellow) text-(--site-ink) hover:bg-[#ffe567] [a]:hover:bg-[#ffe567]");
export const creationInput = "rounded-md border-2 border-input bg-background text-base md:text-sm dark:bg-background";

export function SectionHeading({ id, title, icon: Icon, count, more, children }: {
  id: string;
  title: string;
  icon: LucideIcon;
  count?: number;
  more: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-10 flex-wrap items-center gap-2 sm:gap-3">
      <h2 id={id} className="comic-type flex scroll-mt-6 items-center gap-2 text-[clamp(1.4rem,6.6vw,2.25rem)] sm:gap-2.5">
        <Icon className="size-[0.86em] shrink-0 fill-(--site-yellow) text-(--site-ink)" strokeWidth={2} aria-hidden="true" />
        {title}
      </h2>
      {count !== undefined && (
        <span className="min-w-7 -rotate-4 rounded-sm border-2 border-(--site-ink) bg-(--site-yellow) px-1.5 py-0.5 text-center text-xs font-black text-(--site-ink) shadow-[2px_2px_var(--site-shadow)] sm:text-sm">
          {count}{more && "+"}
        </span>
      )}
      <span className="h-1.5 min-w-0 flex-1 -skew-x-25 border-y-2 border-foreground/30" aria-hidden="true" />
      {children}
    </div>
  );
}

export function EmptyCollection({ title, detail, art, children }: {
  title: string;
  detail: string;
  art: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="creation-panel creation-screen flex min-h-81 flex-col items-center justify-center rounded-lg px-5 py-7 text-center">
      {art}
      <h3 className="comic-type mt-4 text-3xl">{title}</h3>
      <p className="mt-2 mb-5 max-w-[36ch] text-sm leading-5 text-balance text-muted-foreground">{detail}</p>
      {children}
    </div>
  );
}
