import { ChevronRight, Plus } from "lucide-react";
import type { ReactNode } from "react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton, StudioMenu } from "./studio-controls";

type Props = {
  title: string;
  titleId: string;
  addLabel: string;
  addItems: ReactNode;
  addDisabled?: boolean;
  action?: ReactNode;
  children: ReactNode;
};

export function SidebarSection({ title, titleId, addLabel, addItems, addDisabled, action, children }: Props) {
  const addButton = (
    <IconButton label={addLabel} disabled={addDisabled} className="size-7 border border-border text-foreground">
      <Plus aria-hidden="true" className="size-3.5" />
    </IconButton>
  );

  return (
    <Collapsible
      defaultOpen
      render={<section />}
      id={`${titleId}-section`}
      aria-labelledby={titleId}
      className="flex min-h-0 flex-none flex-col px-3.5 data-open:flex-1"
    >
      <div className="@container flex shrink-0 items-center gap-1 py-3 [@media(max-height:480px)]:py-0.5">
        <h2 id={titleId} className="min-w-0 flex-1">
          <CollapsibleTrigger className="group flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-[7px] px-1 text-left text-[13px] font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
            <ChevronRight
              aria-hidden="true"
              className="size-3.5 text-muted-foreground transition-transform group-aria-expanded:rotate-90 motion-reduce:transition-none"
            />
            {title}
          </CollapsibleTrigger>
        </h2>
        {action}
        {addDisabled ? addButton : (
          <DropdownMenu>
            <DropdownMenuTrigger render={addButton} />
            <StudioMenu align="end">{addItems}</StudioMenu>
          </DropdownMenu>
        )}
      </div>
      {/* Let the native scrollbar use the section's end padding. */}
      <CollapsibleContent
        keepMounted
        className="flex min-h-0 flex-1 flex-col [&_.studio-scroll-area]:-me-3.5 [&_.studio-scroll-area]:pe-3.5"
      >
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
