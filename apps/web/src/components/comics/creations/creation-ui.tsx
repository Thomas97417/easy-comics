import type { ReactNode } from "react";
import { CompactCount } from "@/components/compact-count";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { comicButton } from "../comic-layout";

export const creationButton = comicButton;
export const publishButton = cn(buttonVariants({ variant: "brand" }), comicButton);
export const readButton = cn(buttonVariants({ variant: "secondary" }), comicButton);
export const creationInput = "rounded-md border-input bg-background text-base md:text-sm dark:bg-background";

export function SectionHeading({ id, title, count, children }: {
  id: string;
  title: string;
  count?: number;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-[2.875rem] flex-wrap items-center gap-x-3 gap-y-2 @max-[21rem]/projects:gap-x-2">
      <div className="flex items-end gap-2.5">
        <h2 id={id} className="comic-type section-title scroll-mt-6 text-[clamp(1.5rem,5vw,2rem)] lg:max-xl:text-[1.75rem]">
          {title}
        </h2>
        <span role="status" className="min-w-[2ch] font-mono text-sm leading-none font-bold text-muted-foreground @max-[21rem]/projects:sr-only">
          {count !== undefined && <><span className="sr-only">{title} </span><CompactCount count={count} /></>}
        </span>
      </div>
      {children}
    </div>
  );
}
