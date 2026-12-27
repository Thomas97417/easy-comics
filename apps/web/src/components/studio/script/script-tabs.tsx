import { BookOpen, Library, MessagesSquare, Workflow } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import { referenceLists } from "../agent/reference-preview";
import { useStory } from "./story-studio";

export const views = [
  { id: "series", label: "Série", Icon: Library, hint: "Construis ton univers et l’intrigue de la série." },
  { id: "chapter", label: "Chapitre", Icon: Workflow, hint: "Organise les scènes et relie-les aux pages." },
  { id: "pages", label: "Pages et dialogues", Icon: MessagesSquare, hint: "Écris les textes qui apparaissent sur les planches." },
  { id: "references", label: "Références IA", Icon: BookOpen, hint: "Choisis ce que l’IA recevra avec ton message." },
] as const;

function ReferenceCount() {
  const { references } = useStory();
  const preview = useDraftValue(references);
  if (!preview) return null;
  const { count } = referenceLists(preview);
  const label = count === 1 ? "référence jointe" : "références jointes";
  return (
    <span aria-live="polite" className={cn(
      "inline-flex min-w-4 justify-center rounded-full px-1 text-[10px] leading-4 font-semibold tabular-nums",
      count ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
    )}>
      {count}<span className="sr-only"> {label}</span>
    </span>
  );
}

export function ScriptTabs() {
  const { comic } = useStory();
  return (
    <TabsList variant="line" aria-label="Vues de la trame"
      className="w-full shrink-0 gap-1 p-0 group-data-horizontal/tabs:h-11 @min-[840px]/script:w-fit @min-[840px]/script:group-data-horizontal/tabs:h-13">
      {views.map(({ id, label, Icon, hint }) => {
        const description = id === "chapter" && comic.webtoon ? "Organise les scènes et relie-les aux séquences." : hint;
        return (
          <Tooltip key={id}>
            <TooltipTrigger delay={450} render={
              <TabsTrigger value={id} aria-label={label} aria-description={description}
                className={cn(
                  "h-full flex-auto gap-1 border-0 px-1 text-muted-foreground transition-colors hover:text-foreground",
                  "data-active:text-primary dark:data-active:text-primary after:rounded-t-full after:bg-primary group-data-horizontal/tabs:after:-bottom-px",
                  "focus-visible:rounded-md focus-visible:-outline-offset-4 focus-visible:ring-0",
                  "@min-[540px]/script:gap-1.5 @min-[540px]/script:px-2 @min-[540px]/script:text-[13px] @min-[960px]/script:px-3",
                )}>
                <Icon aria-hidden="true" className="size-4 @max-[540px]/script:hidden" />
                {id === "pages" ? <>
                  <span className="@max-[400px]/script:hidden">{label}</span>
                  <span className="@min-[400px]/script:hidden">Dialogues</span>
                </> : label}
                {id === "references" && <ReferenceCount />}
              </TabsTrigger>
            } />
            <TooltipContent side="bottom" className="rounded-md">{description}</TooltipContent>
          </Tooltip>
        );
      })}
    </TabsList>
  );
}
