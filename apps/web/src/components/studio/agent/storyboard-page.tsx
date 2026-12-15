import { useId, useLayoutEffect, useRef, useState } from "react";
import { FileText, Layers3, LayoutGrid } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { StoryboardPage, StoryboardSection } from "@/lib/comic/agent/storyboard";
import { cn } from "@/lib/utils";
import { SavedImage } from "./thumbnail";
import { StoryboardSteps, type StepProps } from "./storyboard-steps";

function PageMap({ page, active, jump, draftKey, outputs }: Pick<StepProps, "draftKey" | "outputs"> & {
  page: StoryboardPage;
  active?: number;
  jump: (index: number) => void;
}) {
  if (!page.size || !page.sections.some((section) => section.bounds)) return null;
  const { width, height } = page.size;
  return (
    <aside className="hidden w-[30%] shrink-0 overflow-y-auto border-r bg-muted/40 p-5 [container-type:size] [scrollbar-width:thin] md:block">
      <h3 className="mb-4 flex items-center gap-2 text-xs font-semibold">
        <LayoutGrid aria-hidden="true" className="size-4 text-muted-foreground" />
        Vue d’ensemble
      </h3>
      <div
        className="relative mx-auto overflow-hidden border border-input bg-background shadow-sm"
        style={{ aspectRatio: width / height, maxWidth: `max(4rem, (100cqh - 5.75rem) * ${width / height})` }}
      >
        {page.sections.map(({ bounds, number, steps }, index) => {
          if (!bounds) return null;
          const illustration = steps.find((step) => step.illustration)?.illustration;
          const output = illustration && outputs[illustration - 1];
          return (
            <button
              type="button"
              key={index}
              aria-label={`Aller à la case ${number}`}
              aria-current={active === index || undefined}
              onClick={() => jump(index)}
              className="group absolute grid place-items-center overflow-hidden border border-input bg-muted text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-primary focus-visible:-outline-offset-2 aria-current:border-primary aria-current:bg-accent aria-current:text-accent-foreground"
              style={{
                left: `${100 * bounds.x / width}%`, top: `${100 * bounds.y / height}%`,
                width: `${100 * bounds.width / width}%`, height: `${100 * bounds.height / height}%`,
              }}
            >
              {output && <SavedImage draftKey={draftKey} file={output} alt="" className="absolute inset-0 size-full rounded-none border-0" />}
              <span className={cn(
                "relative grid size-6 place-items-center rounded-full group-aria-current:bg-primary group-aria-current:text-primary-foreground",
                output && "bg-background text-foreground",
              )}>{number}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-xs leading-5 text-pretty text-muted-foreground">
        Sélectionnez une case pour accéder à son contenu.
      </p>
    </aside>
  );
}

function SectionHeading({ section }: { section: StoryboardSection }) {
  const { number, group } = section;
  const label = number ? `Case ${number}` : group ? "Groupe" : "Éléments de la planche";
  return (
    <h4 className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b bg-muted/45 px-4 py-2.5 text-[13px] font-semibold">
      <span className="text-primary">{label}</span>
      {group && (
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
          <Layers3 aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          {group.name !== label && group.name}
          <span className="shrink-0 text-[11px] font-normal text-muted-foreground">· {group.ids.length} calques</span>
        </span>
      )}
    </h4>
  );
}

export function StoryboardPageView({ page, ...props }: StepProps & { page: StoryboardPage }) {
  const { editing, changes, edit } = props;
  const { nameIndex, size } = page;
  const name = nameIndex === undefined ? page.name : changes[nameIndex] ?? page.name;
  const renaming = editing && nameIndex !== undefined;
  const list = useRef<HTMLOListElement>(null);
  const titleId = useId();
  const [active, setActive] = useState<number>();
  const lastEditing = useRef(editing);
  const layout = page.layouts.join(" · ");

  // Expanding the fields above the selected case would otherwise push it out of view.
  useLayoutEffect(() => {
    if (lastEditing.current !== editing && active !== undefined) {
      list.current?.children[active]?.scrollIntoView({ block: "nearest" });
    }
    lastEditing.current = editing;
  }, [editing, active]);

  function jump(index: number) {
    const target = list.current?.children[index];
    if (!(target instanceof HTMLElement)) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }
  return (
    <div className="flex min-h-0 flex-1">
      <PageMap page={page} active={active} jump={jump} draftKey={props.draftKey} outputs={props.outputs} />
      <section
        aria-labelledby={titleId}
        className="studio-scroll-area min-w-0 flex-1 overflow-y-auto overscroll-contain p-4 wrap-anywhere sm:p-6"
        onScroll={(event) => {
          if (active === undefined) return;
          const item = list.current?.children[active]?.getBoundingClientRect();
          const area = event.currentTarget.getBoundingClientRect();
          if (item && (item.bottom < area.top || item.top > area.bottom)) setActive(undefined);
        }}
      >
        <div className="mb-4 flex items-start gap-2.5">
          <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0 flex-1 space-y-1">
            {renaming && (
              <Input
                aria-labelledby={titleId}
                aria-invalid={!name.trim()}
                value={name}
                maxLength={100}
                className="rounded-md text-sm"
                onChange={(event) => edit(nameIndex, event.target.value)}
              />
            )}
            <h3 id={titleId} className={renaming ? "sr-only" : "text-base leading-5 font-semibold"}>
              {renaming ? "Nom de la planche" : name.trim() || "Nom à compléter"}
            </h3>
            <p className="text-xs leading-5 text-muted-foreground">
              {[nameIndex !== undefined && "Nouvelle planche", size && `${size.width} × ${size.height} px`, layout].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>
        {page.sections.filter((section) => section.number).length > 1 && (
          <nav aria-label="Cases de la planche" className="mb-4 flex gap-1.5 overflow-x-auto md:hidden">
            {page.sections.map(({ number }, index) => number && (
              <button
                type="button" key={number}
                className="shrink-0 rounded-md border px-2 py-1.5 font-medium aria-current:bg-accent aria-current:text-accent-foreground"
                aria-current={active === index || undefined}
                onClick={() => jump(index)}
              >
                Case {number}
              </button>
            ))}
          </nav>
        )}
        <ol ref={list} aria-label="Contenu de la planche" className="space-y-4">
          {page.sections.map((section, index) => (
            <li
              key={index}
              tabIndex={-1}
              onFocus={() => setActive(index)}
              data-active={active === index || undefined}
              className="scroll-mt-4 overflow-hidden rounded-xl border bg-background outline-none data-active:border-primary/60"
            >
              <SectionHeading section={section} />
              {!!section.members?.length && (
                <p className="px-4 py-3 text-xs text-muted-foreground">{section.members.join(" · ")}</p>
              )}
              {section.steps.length > 0 && (
                <StoryboardSteps
                  section={section.number ? `Case ${section.number}` : section.group?.name ?? page.name}
                  steps={section.steps}
                  {...props}
                />
              )}
              {!section.steps.length && !section.members?.length && (
                <p className="px-4 py-3 text-xs text-muted-foreground">
                  {section.group ? "Regrouper les calques de la planche." : "Case vide"}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
