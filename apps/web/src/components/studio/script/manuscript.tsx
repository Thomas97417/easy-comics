import { BookOpen, ScrollText, SearchX } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { lineKey, scriptLines, scriptMatches, type ScriptFilter } from "@/lib/comic/script";
import { rightToLeft } from "@/lib/comic/spreads";
import { TextField } from "../inspector-fields";
import { PageThumbnail } from "../page-list-button";
import { useStudioAgent } from "../agent/studio-agent";
import { PageSummaries } from "./page-summaries";
import { useStory } from "./story-studio";
import { ScriptPage, writingClass, type Locate, type ScriptSection } from "./script-page";
import { ScriptToolbar } from "./script-toolbar";

const all: ScriptFilter = { query: "", kind: "all" };

export function Manuscript({ editor, onLocate, focus }: {
  editor: ComicEditor;
  onLocate: Locate;
  focus?: string;
}) {
  const { comic } = editor;
  const { summaries, openSummaries } = useStory();
  const { isAuthenticated } = useStudioAgent();
  const prefix = useId();
  const body = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState(all);
  const [matches, setMatches] = useState<ReturnType<typeof scriptMatches>>();
  const showScenario = matches?.scenario ?? true;
  const sections = useMemo(() => comic.pages.flatMap((page, index): ScriptSection[] => {
    const match = matches?.pages.get(page.id);
    const lines = scriptLines(page, rightToLeft(comic)).filter(line => !matches || match?.lines.has(lineKey(line)));
    const scene = !matches || !!match?.scene;
    return scene || lines.length ? [{ page, number: index + 1, scene, lines }] : [];
  }), [comic, matches]);
  const count = sections.reduce((total, section) => total + section.lines.length, 0);

  function search(next: ScriptFilter) {
    setFilter(next);
    // Garder le résultat à l’écran pendant la correction, même si le mot recherché disparaît.
    setMatches(next.query.trim() || next.kind !== "all" ? scriptMatches(comic, next) : undefined);
    if (body.current) body.current.scrollTop = 0;
  }

  function jump(id: string) {
    document.getElementById(prefix + id)?.scrollIntoView?.({ block: "start" });
  }

  useEffect(() => { if (focus) jump(focus); }, [focus]);

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)]">
      <ScriptToolbar editor={editor} filter={filter} onFilter={search} count={count} />
      <div className="flex min-h-0">
        <nav aria-label="Sommaire du scénario" className="hidden w-51 shrink-0 border-r bg-muted/30 md:flex md:flex-col">
          {showScenario && (
            <Button variant="ghost" className="m-2 cursor-pointer justify-start rounded-md" onClick={() => jump("scenario")}>
              <ScrollText /> Scénario du chapitre
            </Button>
          )}
          <ol className="studio-scroll-area min-h-0 space-y-0.5 overflow-y-auto overscroll-contain p-2">
            {sections.map(({ page, lines }) => (
              <li key={page.id}>
                <button type="button" onClick={() => jump(page.id)} aria-label={`Aller à ${page.name}`}
                  className="flex w-full cursor-pointer items-center gap-2 rounded-md p-1.5 text-left hover:bg-accent focus-visible:ring-1 focus-visible:ring-ring">
                  <PageThumbnail page={page} className="h-11 w-8" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{page.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {filter.kind === "scenario" ? (page.scene ? "Scène rédigée" : "À écrire") :
                        `${lines.length} texte${lines.length > 1 ? "s" : ""}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
        <div ref={body} className="studio-scroll-area min-w-0 flex-1 divide-y overflow-y-auto overscroll-contain px-4 sm:px-7">
          {showScenario && (
            <section id={prefix + "scenario"} className="space-y-2 py-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Scénario du chapitre</h3>
                {isAuthenticated && <Button variant="outline" size="sm" className="cursor-pointer rounded-md"
                  onClick={() => openSummaries()}><BookOpen /> Résumés des pages</Button>}
              </div>
              <TextField multiline commitOnPause maxLength={60000} label="Scénario du chapitre" value={comic.scenario ?? ""}
                placeholder="L’objectif du chapitre, les obstacles et la scène finale…"
                className={writingClass + " min-h-24"} onCommit={editor.setScenario} />
            </section>
          )}
          {sections.map(section => (
            <div id={prefix + section.page.id} key={section.page.id} className="py-5">
              <ScriptPage section={section} editor={editor} onLocate={onLocate} filtered={!!matches} />
            </div>
          ))}
          {!showScenario && !sections.length && (
            <div className="grid h-full place-content-center justify-items-center gap-3 text-muted-foreground">
              <SearchX className="size-6" /> Aucun résultat
              <Button variant="outline" className="cursor-pointer rounded-md" onClick={() => search(all)}>Tout afficher</Button>
            </div>
          )}
        </div>
      </div>
      {isAuthenticated && summaries && <PageSummaries comic={comic} />}
    </div>
  );
}
