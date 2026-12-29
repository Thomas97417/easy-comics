import { ChevronRight, PencilLine } from "lucide-react";
import type { WritingPreview } from "@my-better-t-app/backend/agent/activity";
import { storyAreas } from "./story-areas";
import type { Turn } from "./types";

function Cursor() {
  return <span aria-hidden className="ml-0.5 inline-block h-[1em] w-0.5 translate-y-0.5 rounded-full bg-primary motion-safe:animate-pulse" />;
}

function Writing({ group }: { group: WritingPreview }) {
  const { title: area, Icon } = storyAreas[group.scope];
  const title = group.scope === "collection" ? "Regrouper en série" : area;
  const { items, earlier, prepared } = group;
  return (
    <section aria-label={"Brouillon · " + title} aria-busy={!prepared}
      className="overflow-hidden rounded-xl border border-dashed bg-card text-xs leading-5 wrap-anywhere">
      <details open className="group/writing">
        <summary className="flex cursor-pointer list-none flex-wrap items-center gap-1.5 px-3 py-2.5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
          <Icon className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="mr-auto font-semibold">{title}</span>
          <span className="text-muted-foreground">{prepared ? "Brouillon" : "Brouillon en cours…"}</span>
          <ChevronRight className="size-3.5 shrink-0 group-open/writing:rotate-90" aria-hidden />
        </summary>
        <div className="border-t px-3">
          {earlier > 0 && <p className="pt-2 text-[11px] text-muted-foreground">
            {earlier === 1 ? "1 élément précédent masqué" : earlier + " éléments précédents masqués"}
          </p>}
          <ol className="divide-y">
            {items.map((item, index) => {
              const typing = !prepared && index === items.length - 1;
              return (
                <li key={earlier + index} className="space-y-1 py-2.5">
                  <div className="text-[11px] font-medium text-muted-foreground">{item.label}</div>
                  {item.title && <p className="font-semibold">{item.title}{typing && !item.text && <Cursor />}</p>}
                  {item.text && <p className="border-l-2 border-primary/60 pl-2 whitespace-pre-wrap">
                    {item.text}{typing && <Cursor />}
                  </p>}
                </li>
              );
            })}
          </ol>
        </div>
      </details>
    </section>
  );
}

export function LiveReply({ turn }: { turn: Turn }) {
  const { liveNote, writing, draft } = turn.planningUsage ?? {};
  return (
    <>
      {writing?.map(group => <Writing key={group.scope} group={group} />)}
      {!!writing?.length && <p className="text-[11px] leading-4 text-muted-foreground">
        Tu pourras valider chaque proposition à la fin.
      </p>}
      {liveNote && liveNote !== turn.partial && (
        <div className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground" aria-busy="true">
          <PencilLine aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <p><span className="font-medium text-foreground">Choix créatif</span> · {liveNote}</p>
        </div>
      )}
      {turn.partial && <p className="whitespace-pre-wrap" aria-busy="true">{turn.partial}{!draft && <Cursor />}</p>}
    </>
  );
}
