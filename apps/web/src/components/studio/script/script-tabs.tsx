import { BookOpen, Library, MessagesSquare, Workflow } from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { useDraftValue } from "@/hooks/use-draft-value";
import { referenceLists } from "../agent/reference-preview";
import { ChapterNavigation } from "./chapter-navigation";
import { useStory } from "./story-studio";
import type { useChapterNavigation } from "./use-chapter-navigation";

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
    <span title={count + " " + label} aria-live="polite"
      className="inline-flex min-w-4 justify-center rounded bg-accent px-1 text-[10px] leading-4 font-semibold text-accent-foreground tabular-nums">
      {count}<span className="sr-only"> {label}</span>
    </span>
  );
}

export function ScriptTabs({ editor, navigation }: {
  editor: ComicEditor;
  navigation: ReturnType<typeof useChapterNavigation>;
}) {
  const { view } = useStory();
  const hint = view === "chapter" && editor.comic.webtoon ? "Organise les scènes et relie-les aux séquences." :
    views.find(item => item.id === view)?.hint;
  return (
    <div className="grid min-w-0 justify-items-center gap-1.5 @max-[810px]/script:order-last @max-[810px]/script:w-full">
      <TabsList aria-label="Vues de la trame" className="rounded-lg @max-[810px]/script:w-full @max-[410px]/script:[&_[role=tab]]:text-[11px]">
        {views.map(({ id, label, Icon }) => id === "chapter" && navigation ?
          <ChapterNavigation key={id} editor={editor} navigation={navigation} /> : (
          <TabsTrigger key={id} value={id} aria-label={label}
            className="cursor-pointer rounded-md px-2.5 font-medium @max-[640px]/script:gap-1 @max-[640px]/script:px-1 @min-[1280px]/script:px-4">
            <Icon className="size-3.5 @max-[640px]/script:hidden" />
            {id === "pages" ? <>
              <span className="@min-[640px]/script:hidden">Dialogues</span>
              <span className="@max-[640px]/script:hidden">{label}</span>
            </> : id === "references" && navigation ? <>
              <span className="@min-[416px]/script:hidden">Réf. IA</span>
              <span className="@max-[416px]/script:hidden">{label}</span>
            </> : label}
            {id === "references" && <ReferenceCount />}
          </TabsTrigger>
        ))}
      </TabsList>
      <p className="text-center text-[11px] leading-4 text-muted-foreground @min-[640px]/script:text-xs">{hint}</p>
    </div>
  );
}
