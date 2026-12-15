import { useId, useLayoutEffect, useRef, useState } from "react";
import { FileText, Layers3 } from "lucide-react";
import { frameKey } from "@my-better-t-app/backend/agent/review";
import { CompactCount } from "@/components/compact-count";
import { Input } from "@/components/ui/input";
import type { StoryboardPage, StoryboardSection } from "@/lib/comic/agent/storyboard";
import { PageMap } from "./storyboard-map";
import { AnnotationBlock } from "./storyboard-annotation";
import { StoryboardSteps, type StepProps } from "./storyboard-steps";
import { Choice, sectionKeys } from "./storyboard-review";

function SectionHeading({ section, pageId, pageName, draft, review }: Pick<StepProps, "draft" | "review"> & {
  section: StoryboardSection;
  pageId: string;
  pageName: string;
}) {
  const { number, group } = section;
  const label = number ? `Case ${number}` : group ? "Groupe" : "Éléments de la planche";
  const sectionId = section.existingFrame ? group?.id : section.frameId ?? group?.id;
  const heading = (
    <h4 className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-semibold">
      <span className="text-primary">{label}</span>
      {group && (
        <span className="inline-flex min-w-0 flex-wrap items-center gap-1.5">
          <Layers3 aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          {group.name !== label && group.name}
          <span className="shrink-0 text-[11px] font-normal text-muted-foreground">· <CompactCount count={group.ids.length} /> calques</span>
        </span>
      )}
    </h4>
  );
  return (
    <AnnotationBlock
      draft={sectionId ? draft : undefined}
      target={{ pageId, sectionId, label: [pageName, label, !number && group?.name].filter(Boolean).join(" · ") }}
      heading={<>
        {heading}
        {review && <Choice review={review} keys={sectionKeys(section, review)} label={pageName + " · " + label} whole />}
      </>}
      className="border-b bg-muted/45 px-4 py-2.5"
    />
  );
}

export function StoryboardPageView({ page, ...props }: StepProps & { page: StoryboardPage }) {
  const { editing, draft, review } = props;
  const { nameIndex, size } = page;
  const name = nameIndex === undefined ? page.name : draft?.changes[nameIndex] ?? page.name;
  const pageName = name.trim() || page.name;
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
      <PageMap page={page} active={active} jump={jump} {...props} />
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
        <AnnotationBlock
          draft={draft}
          target={{ pageId: page.id, label: pageName }}
          className="-mx-2 -mt-2 mb-2 rounded-lg p-2"
          heading={
            <>
              <FileText aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1 space-y-1">
                {renaming && (
                  <Input
                    aria-labelledby={titleId}
                    aria-invalid={!name.trim()}
                    value={name}
                    maxLength={100}
                    className="rounded-md text-sm"
                    onChange={(event) => draft?.rename(page, event.target.value)}
                  />
                )}
                <h3 id={titleId} className={renaming ? "sr-only" : "text-base leading-5 font-semibold"}>
                  {renaming ? "Nom de la planche" : name.trim() || "Nom à compléter"}
                </h3>
                <p className="text-xs leading-5 text-muted-foreground">
                  {[nameIndex !== undefined && "Nouvelle planche", size && `${size.width} × ${size.height} px`, layout].filter(Boolean).join(" · ")}
                </p>
              </div>
              {review && nameIndex !== undefined && review.keys.includes(String(nameIndex)) && (
                <Choice review={review} keys={[String(nameIndex)]} label={pageName} />
              )}
            </>
          }
        />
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
              <SectionHeading section={section} pageId={page.id} pageName={pageName} draft={draft} review={review} />
              {review && section.frameId && review.keys.includes(frameKey(section.frameId)) && sectionKeys(section, review).length > 1 && (
                <div className="mx-4 flex items-center gap-2 border-b py-3 text-xs text-muted-foreground">
                  Nouveau cadre
                  <Choice review={review} keys={[frameKey(section.frameId)]} label={pageName + " · Cadre " + section.number} />
                </div>
              )}
              {!!section.members?.length && (
                <p className="px-4 py-3 text-xs text-muted-foreground">{section.members.join(" · ")}</p>
              )}
              {section.steps.length > 0 && (
                <StoryboardSteps
                  pageName={pageName}
                  onMap={!!size && !!section.bounds}
                  section={section.number ? `Case ${section.number}` : section.group?.name}
                  steps={section.steps}
                  {...props}
                />
              )}
              {review && section.groupIndex !== undefined && sectionKeys(section, review).length > 1 && (
                <div className="mx-4 flex items-center gap-2 border-t py-3 text-xs text-muted-foreground">
                  <Layers3 aria-hidden="true" className="size-4" /> Regrouper les calques
                  <Choice review={review} keys={[String(section.groupIndex)]} label={pageName + " · Groupe " + section.group?.name} />
                </div>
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
