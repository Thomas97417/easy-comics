import { ArrowUpRight, BookOpen, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { useStudioAgent } from "../agent/studio-agent";
import { TextField } from "../inspector-fields";
import { writingClass } from "./script-page";
import { useStory } from "./story-studio";

type Props = { editor: ComicEditor; open: boolean; onChange: (open: boolean) => void };

export function ScenarioReminder({ editor, open, onChange }: Props) {
  const { openScenario, openSummaries } = useStory();
  const { isAuthenticated } = useStudioAgent();
  return (
    <Collapsible open={open} onOpenChange={onChange} className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <CollapsibleTrigger className="group flex cursor-pointer items-center gap-1 py-1.5 text-left font-semibold hover:text-primary">
          <ChevronRight className="size-4 text-muted-foreground group-aria-expanded:rotate-90" />
          Scénario du chapitre
        </CollapsibleTrigger>
        {isAuthenticated && <Button variant="outline" size="sm" className="cursor-pointer rounded-md"
          onClick={() => openSummaries()}><BookOpen /> Résumés des pages</Button>}
      </div>
      <CollapsibleContent keepMounted className="space-y-2 pt-2">
        <div className="flex flex-wrap items-center justify-between gap-1 text-muted-foreground">
          <span>Ce texte est partagé avec l’onglet Chapitre. Il reste hors des planches.</span>
          <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={openScenario}>Ouvrir dans Chapitre <ArrowUpRight className="size-3.5" /></button>
        </div>
        <TextField multiline commitOnPause maxLength={60000} label="Scénario du chapitre" value={editor.comic.scenario ?? ""}
          placeholder="L’objectif du chapitre, les obstacles et la scène finale…"
          className={writingClass + " min-h-24"} onCommit={editor.setScenario} />
      </CollapsibleContent>
    </Collapsible>
  );
}
