import type { ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export function ActionTooltip({
  description,
  disabled,
  children,
  className,
}: {
  description: ReactNode;
  disabled?: boolean;
  children: ReactElement;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={disabled ? <span className="inline-flex shrink-0">{children}</span> : children} />
      <TooltipContent sideOffset={7} className={cn("max-w-60 rounded-md shadow-md", className)}>
        {description}
      </TooltipContent>
    </Tooltip>
  );
}
