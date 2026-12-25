import { useEffect, useState } from "react";
import { AlignLeft, ArrowUpRight, LoaderCircle, PencilLine, PenLine, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { matchMemory, narrativePreviews, readStory, type Memory, type NarrativeEntry, type Story } from "@/lib/comic/agent/narrative";
import { cn } from "@/lib/utils";
import { PageThumbnail } from "../page-list-button";
import { useStory } from "../script/story-studio";

type Props = {
  story: Story;
  memory: Memory;
  hidden?: boolean;
  request?: string;
  edit?: (entry: NarrativeEntry, button: HTMLButtonElement) => void;
};

function PageSummary({ entry, edit, attached }: { entry: NarrativeEntry; edit: Props["edit"]; attached: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const { openSummaries } = useStory();
  const { page, cached, excerpt } = entry;
  const text = cached?.summary ?? excerpt;
  const preview = Array.from(text).slice(0, 280).join("").split("\n", 5).join("\n");
  const Icon = cached?.corrected ? PenLine : cached?.summary ? Sparkles : AlignLeft;
  return (
    <li className="flex items-start gap-3 py-4 sm:gap-5 sm:py-5">
      <PageThumbnail page={page} className="mt-1 hidden h-22 w-16 sm:flex" />
      <div className="min-w-0 flex-1">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="truncate text-sm font-semibold" title={page.name}>{page.name}</h3>
            <span className={cn(
              "inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground",
              cached?.corrected && "bg-accent text-accent-foreground",
            )}>
              <Icon aria-hidden="true" className="size-3" />
              {cached?.corrected ? "Votre résumé" : cached?.summary ? "Résumé IA" : "Extrait"}
            </span>
            {attached && <span className="text-[11px] font-medium text-primary">Aperçu joint</span>}
          </div>
          {edit ? <Button
            type="button" size="sm" variant="outline" className="rounded-md"
            aria-label={`Modifier le résumé · ${page.name}`}
            onClick={(event) => edit(entry, event.currentTarget)}
          >
            <PencilLine aria-hidden="true" /> Modifier
          </Button> : (
            <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              aria-label={`Ouvrir dans Pages et dialogues · ${page.name}`} onClick={() => openSummaries(entry)}>
              Ouvrir dans Pages et dialogues <ArrowUpRight className="size-3.5" />
            </button>
          )}
        </div>
        <p className="text-[13px] leading-5 whitespace-pre-line wrap-anywhere">
          {expanded || preview === text ? text : preview.trimEnd() + "…"}
        </p>
        {preview !== text && (
          <button type="button" aria-expanded={expanded} className="mt-1 font-medium text-primary hover:underline"
            onClick={() => setExpanded(!expanded)}>
            {expanded ? "Réduire" : "Tout lire"}
          </button>
        )}
      </div>
    </li>
  );
}

export function NarrativePages({ story, memory, hidden, edit, request }: Props) {
  const [result, setResult] = useState<{ story: Story; pages?: Awaited<ReturnType<typeof readStory>> }>();
  useEffect(() => {
    let current = true;
    void readStory(story).then(
      (pages) => { if (current) setResult({ story, pages }); },
      () => { if (current) setResult({ story }); },
    );
    return () => { current = false; };
  }, [story]);

  if (result?.story !== story) return hidden ? null : (
    <p role="status" className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> Lecture des pages…
    </p>
  );
  if (!result.pages) return hidden ? null : <p role="alert" className="p-6 text-destructive">Lecture des pages impossible.</p>;
  const entries = matchMemory(result.pages, memory);
  const previews = request === undefined ? undefined : narrativePreviews(entries, request);
  return (
    <ol hidden={hidden} className="studio-scroll-area min-h-0 divide-y overflow-y-auto overscroll-contain px-4 sm:px-6">
      {entries.map((entry) => (
        <PageSummary key={entry.page.id} entry={entry} edit={edit} attached={!!previews?.has(entry)} />
      ))}
    </ol>
  );
}
