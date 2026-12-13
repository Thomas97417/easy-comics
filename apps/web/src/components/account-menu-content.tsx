import type { ComponentProps } from "react";
import { DropdownMenuContent } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export function AccountMenuContent({ className, ...props }: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align="end"
      sideOffset={10}
      collisionPadding={16}
      lang="fr"
      className={cn(
        "max-w-[calc(100vw-2rem)] rounded-2xl border-2 border-brand-foreground p-1.5 ring-0 dark:border-black",
        "shadow-[4px_4px_0_var(--brand-foreground)] dark:shadow-black",
        className,
      )}
      {...props}
    />
  );
}
