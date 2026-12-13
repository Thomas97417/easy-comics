import type { ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

export function ActionTooltip({
  description,
  disabled,
  children,
}: {
  description: ReactNode;
  disabled?: boolean;
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={disabled ? <span className="inline-flex shrink-0">{children}</span> : children} />
      <TooltipContent sideOffset={7} className="max-w-60 rounded-md shadow-md">
        {description}
      </TooltipContent>
    </Tooltip>
  );
}
