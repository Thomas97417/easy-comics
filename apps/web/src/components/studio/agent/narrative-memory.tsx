import { useEffect, useState } from "react";
import { BookOpenText, ChevronDown, Pencil } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { readNarrative, type Memory, type Story } from "@/lib/comic/agent/narrative";
import { IconButton } from "../studio-controls";
import { CorrectSummary, type Summary } from "./correct-summary";

type Props = {
  draftKey: string;
  story: Story;
  memory: Memory;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  busy?: boolean;
};

function PageSummaries({ story, memory, edit }: Pick<Props, "story" | "memory"> & {
  edit: (entry: Summary) => void;
}) {
  const [result, setResult] = useState<{
    story: Story; memory: Memory; pages?: Awaited<ReturnType<typeof readNarrative>>;
  }>();
  useEffect(() => {
    let current = true;
    void readNarrative(story, memory).then(
      (pages) => { if (current) setResult({ story, memory, pages }); },
      () => { if (current) setResult({ story, memory }); },
    );
    return () => { current = false; };
  }, [story, memory]);
  if (result?.story !== story || result.memory !== memory) return <p>Lecture des pages…</p>;
  if (!result.pages) return <p>Lecture des pages impossible.</p>;
  return (
    <ol className="studio-scroll-area max-h-40 divide-y overflow-y-auto overscroll-contain">
      {result.pages.map(({ page, excerpt, cached }) => (
        <li key={page.id} className="py-1.5 wrap-anywhere">
          <div className="flex items-center gap-1.5">
            <span className="truncate font-medium text-foreground">{page.name}</span>
            <span className="shrink-0">
              {cached?.corrected ? "Résumé corrigé" : cached?.summary ? "Résumé IA" : "Extrait"}
            </span>
            {cached?.summary && (
              <IconButton
                label={`Corriger le résumé · ${page.name}`}
                className="ml-auto size-6 shrink-0"
                onClick={() => edit({
                  name: page.name, pageId: page.id, fingerprint: cached.fingerprint, previous: cached.summary!,
                })}
              >
                <Pencil aria-hidden="true" />
              </IconButton>
            )}
          </div>
          <p className="whitespace-pre-line">{cached?.summary ?? excerpt}</p>
        </li>
      ))}
    </ol>
  );
}

export function NarrativeMemory({ draftKey, story, memory, enabled, onEnabledChange, busy }: Props) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Summary>();
  if (!story.length) return null;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="mb-2 text-[11px] leading-4 text-muted-foreground">
      <CollapsibleTrigger
        type="button"
        className="flex w-full cursor-pointer items-center gap-1.5 rounded-sm hover:text-foreground focus-visible:outline-ring"
      >
        <BookOpenText aria-hidden="true" className="size-3.5" />
        <span className="font-medium">Mémoire narrative</span>
        <span>· {enabled ? story.length + (story.length === 1 ? " page" : " pages") : "désactivée"}</span>
        <ChevronDown aria-hidden="true" className={`ml-auto size-3.5 ${open ? "rotate-180" : ""}`} />
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-2 rounded-md border bg-background px-2.5 py-2">
        <label className="flex items-center gap-2 text-xs font-medium text-foreground">
          <Checkbox
            aria-label="Inclure dans cette demande"
            checked={enabled}
            disabled={busy}
            onCheckedChange={onEnabledChange}
            className="size-3.5 rounded-sm"
          />
          Inclure dans cette demande
        </label>
        {editing ? (
          <CorrectSummary draftKey={draftKey} entry={editing} close={() => setEditing(undefined)} />
        ) : (
          <>
            <p>
              Les agents partagent les résumés de cette BD. Le chat reçoit le récit jusqu’à la page active et
              quatre aperçus maximum. La dernière planche illustrée et une page citée par numéro peuvent guider les dessins.
            </p>
            {open && <PageSummaries story={story} memory={memory} edit={setEditing} />}
          </>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
