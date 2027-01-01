import { ArrowUpRight, ChevronDown, NotebookPen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useStory } from "./story-studio";

export function SceneNote({ pageId, scene }: { pageId: string; scene: string }) {
  const { openPage } = useStory();
  return (
    <Collapsible className="min-w-0 border-b bg-background px-3 text-xs">
      <CollapsibleTrigger aria-label="Notes de scène" className="group flex w-full items-center gap-2 py-2 text-muted-foreground">
        <NotebookPen className="size-3.5 shrink-0" />
        <span className="font-medium text-foreground">Scène</span>
        <span className="truncate group-aria-expanded:hidden">{scene}</span>
        <ChevronDown className="ml-auto size-4 shrink-0 group-aria-expanded:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="studio-scroll-area max-h-24 overflow-y-auto text-[13px] whitespace-pre-wrap wrap-anywhere">{scene}</p>
        <Button type="button" variant="link" className="px-0" onClick={() => openPage(pageId)}>
          Modifier dans Trame <ArrowUpRight />
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
}
