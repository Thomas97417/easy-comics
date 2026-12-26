import { useLayoutEffect, useRef } from "react";
import { ArrowUpRight, Check, CircleCheck, CirclePlus, LockKeyhole, MessagesSquare, Sparkles } from "lucide-react";
import { maxVisualCards } from "@my-better-t-app/backend/agent/cards";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useStory } from "../script/story-studio";
import { MemoryDialog } from "./narrative-memory";
import { ReferenceCards } from "./reference-cards";
import { ReferenceList } from "./reference-list";
import { referenceLists, type ReferencePreview } from "./reference-preview";

function AlwaysIncluded({ pageName }: { pageName: string }) {
  return (
    <section className="space-y-1.5 text-muted-foreground">
      <h4 className="flex items-center gap-1.5 font-semibold">
        <LockKeyhole className="size-3.5" /> Toujours inclus
      </h4>
      <ul className="flex flex-wrap gap-x-4 gap-y-0.5 leading-4">
        {["Échanges récents", "Liste des pages", "Détails des calques et textes de « " + pageName + " »"].map(label => (
          <li key={label} className="flex items-start gap-2 wrap-anywhere">
            <Check className="mt-0.5 size-3.5 shrink-0" /> {label}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function References({ preview }: { preview: ReferencePreview }) {
  const { openAgent, referenceTarget } = useStory();
  const { title, pageName, activeCards } = preview;
  const { included, once, available, waiting, count } = referenceLists(preview);
  const body = useRef<HTMLDivElement>(null);
  const focused = useRef<{ id: string; element: HTMLElement; keyboard: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!referenceTarget) return;
    const row = body.current?.querySelector<HTMLElement>(`[data-target="${referenceTarget}"]`);
    const target = row?.querySelector<HTMLElement>("button") ?? row;
    target?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: "nearest" });
  }, [referenceTarget]);

  // En navigation clavier, conserver le focus sur l’interrupteur déplacé.
  useLayoutEffect(() => {
    const origin = focused.current;
    if (!origin || origin.element.isConnected || !body.current) return;
    focused.current = null;
    const rows = body.current.querySelectorAll<HTMLElement>("[data-reference]");
    const row = Array.from(rows).find(item => item.dataset.reference === origin.id);
    row?.querySelector<HTMLElement>('[role="switch"]')?.focus({ preventScroll: true });
    if (origin.keyboard) row?.scrollIntoView?.({ block: "nearest" });
  });

  return (
    <div ref={body} className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25"
      onFocusCapture={({ target }) => {
        const id = target.closest<HTMLElement>("[data-reference]")?.dataset.reference;
        focused.current = id && target.getAttribute("role") === "switch"
          ? { id, element: target, keyboard: target.matches(":focus-visible") } : null;
      }}>
      <div className="mx-auto max-w-5xl px-4 py-3.5 @min-[640px]/script:px-7 @min-[640px]/script:py-5">
        <header className="mb-4 flex min-w-0 items-center justify-between gap-3 border-b pb-3.5 @min-[640px]/script:mb-5 @min-[640px]/script:pb-4">
          <h3 className="flex shrink-0 items-center gap-2 font-semibold tracking-tight @max-[640px]/script:text-sm @min-[640px]/script:text-lg">
            <Sparkles aria-hidden="true" className="size-4 text-primary @min-[640px]/script:size-5" />
            <span className="@min-[640px]/script:hidden">Prochain message</span>
            <span className="hidden @min-[640px]/script:block">Ce que l’IA recevra au prochain message</span>
          </h3>
          <button type="button" aria-label={"Ouvrir la conversation · " + title} title={"Ouvrir la conversation · " + title}
            className="inline-flex min-w-0 cursor-pointer items-center gap-1.5 rounded-lg py-1.5 font-medium text-muted-foreground hover:text-primary @min-[640px]/script:max-w-[45%] @min-[640px]/script:gap-2 @min-[640px]/script:border @min-[640px]/script:bg-card @min-[640px]/script:px-3 @min-[640px]/script:py-2"
            onClick={() => openAgent()}>
            <MessagesSquare className="size-4 shrink-0 @max-[640px]/script:hidden" />
            <span className="truncate">{title}</span><ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" />
          </button>
        </header>
        {activeCards.length > maxVisualCards && (
          <p role="alert" className="mb-4 rounded-lg border border-destructive/40 p-3 text-destructive">
            Pour envoyer un message, garde au maximum huit fiches de personnages et de styles actives.
          </p>
        )}
        <Dialog>
          <div className="grid grid-cols-1 items-start gap-5 @min-[768px]/script:grid-cols-[1.15fr_1fr] @min-[768px]/script:gap-7 @min-[1024px]/script:gap-12">
            <div className="min-w-0 space-y-4">
              <section aria-label="Références jointes au prochain message" className="space-y-2.5">
                <h3 className="flex items-center gap-2 text-base font-semibold" aria-live="polite" aria-atomic="true">
                  <CircleCheck className={count ? "size-5 text-primary" : "size-5 text-muted-foreground"} /> Références jointes
                  <span className={cn("rounded-md px-2 py-0.5 text-xs tabular-nums",
                    count ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{count}</span>
                </h3>
                {count === 0 && <p className="rounded-xl border border-dashed p-4 text-muted-foreground">
                  Aucune référence supplémentaire.
                </p>}
                <ReferenceList preview={preview} rows={once} label="Pour ce message uniquement" active />
                <ReferenceList preview={preview} rows={included} label="Pour cette conversation" active />
              </section>
              <AlwaysIncluded pageName={pageName} />
            </div>
            <section aria-label="Autres références" className="min-w-0 space-y-2.5">
              <h3 className="flex items-center gap-2 text-base font-semibold">
                <CirclePlus className="size-5 text-muted-foreground" /> Autres références
              </h3>
              <ReferenceList preview={preview} rows={available} label="À activer" />
              <ReferenceList preview={preview} rows={waiting} label="Indisponibles pour ce message" />
              <ReferenceCards preview={preview} allIncluded={!waiting.length && !available.length} />
            </section>
          </div>
          <MemoryDialog preview={preview} />
        </Dialog>
      </div>
    </div>
  );
}
