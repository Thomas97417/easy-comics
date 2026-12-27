import { ChevronRight } from "lucide-react";
import { useId, type ReactNode } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
};

const reveal = "[@media(hover:hover)]:opacity-0 group-hover/heading:opacity-100 group-has-[:focus-visible]/heading:opacity-100";

export function ProjectSidebarGroup({ title, actions, children }: Props) {
  const id = useId();
  return (
    <Collapsible defaultOpen render={<section />} aria-labelledby={id} className="mt-5">
      <div className="group/heading mb-1 flex items-center text-muted-foreground">
        <h2 id={id} className="min-w-0 flex-1">
          <CollapsibleTrigger
            className="group flex h-7 w-full cursor-pointer items-center gap-1 rounded-md pl-2.5 text-xs font-medium hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring pointer-coarse:h-8">
            {title}
            <ChevronRight aria-hidden="true" className={cn("size-3.5 group-aria-expanded:rotate-90 motion-safe:transition", reveal)} />
          </CollapsibleTrigger>
        </h2>
        {actions && <div className={cn("flex items-center gap-0.5 motion-safe:transition-opacity", reveal)}>{actions}</div>}
      </div>
      <CollapsibleContent keepMounted
        className="h-(--collapsible-panel-height) overflow-clip motion-safe:transition-[height] motion-safe:duration-150 data-ending-style:h-0 data-starting-style:h-0">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
