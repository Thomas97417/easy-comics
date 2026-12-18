import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MessageSquarePlus, PencilLine } from "lucide-react";
import { annotationKey } from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import type { StoryboardPage } from "@/lib/comic/agent/storyboard";
import { annotationTargets, describePageSettings, focusedSection, sectionKeys, sectionName } from "@/lib/comic/agent/storyboard-content";
import { cn } from "@/lib/utils";
import { PageMap } from "./storyboard-map";
import { AnnotationZone } from "./storyboard-selection";
import { StoryboardAnnotations } from "./storyboard-annotations";
import { StoryboardEditor } from "./storyboard-editor";
import { StoryboardSteps, type StepProps } from "./storyboard-steps";
import { Omitted } from "./storyboard-review";

type Props = StepProps & {
  page: StoryboardPage;
  editable?: boolean;
  header?: (action: ReactNode) => ReactNode;
  navigation?: ReactNode;
  children?: ReactNode;
  estimate?: (count: number) => ReactNode;
  close: () => void;
};

type Mode = "read" | "edit" | "ask";

export function StoryboardPageView({ header, ...props }: Props) {
  const [mode, setMode] = useState<Mode>("read");
  const [hideMarkers, setHideMarkers] = useState(false);
  const action = props.draft && mode === "read" && (
    <Button
      type="button" variant="outline" disabled={props.draft.busy}
      title="Demander une modification à l’IA"
      className="shrink-0 rounded-lg border-primary/30 bg-accent/70 text-accent-foreground hover:bg-accent dark:border-primary/30 dark:hover:bg-accent"
      onClick={() => { setHideMarkers(false); setMode("ask"); }}
    >
      <MessageSquarePlus aria-hidden="true" /> <span>Annoter<span className="hidden sm:inline"> avec l’IA</span></span>
    </Button>
  );
  return (
    <>
      {header ? header(action) : action}
      <PageContent key={props.page.id} {...props} mode={mode} setMode={setMode}
        hideMarkers={hideMarkers} toggleMarkers={() => setHideMarkers((hidden) => !hidden)} />
    </>
  );
}

function PageContent({ page, editable, navigation, children, estimate, close, mode, setMode, hideMarkers, toggleMarkers, ...props }: Props & {
  mode: Mode;
  setMode: (mode: Mode) => void;
  hideMarkers: boolean;
  toggleMarkers: () => void;
}) {
  const { draft, review } = props;
  const [active, setActive] = useState(() => focusedSection(page, draft?.focus));
  const section = page.sections[active] ?? page.sections[0];
  const name = page.nameIndex === undefined ? page.name : draft?.changes[page.nameIndex] || page.name;
  const title = section ? sectionName(section) : name;
  const keys = section && review ? sectionKeys(section, review.keys) : [];
  const omitted = review && keys.length > 0 && keys.every((key) => review.excluded.includes(key));
  const mapped = !!page.size && page.sections.length > 1 && page.sections.every((item) => item.bounds);
  const targets = annotationTargets(page, name, section, draft?.sourceTurnId);
  const notes = draft?.notes.filter((note) => targets.some((target) => annotationKey(note) === annotationKey(target)));
  const selection = mode === "ask" && draft ? { draft, targets, hideMarkers, toggleMarkers, finish: back } : undefined;
  const content = useRef<HTMLDivElement>(null);
  function back() {
    setMode("read");
  }

  useLayoutEffect(() => {
    if (mode !== "ask") return;
    const region = content.current;
    region?.querySelector<HTMLButtonElement>(".storyboard-target")?.focus({ preventScroll: true });
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape" || region?.querySelector("[data-popup-open]")) return;
      event.preventDefault();
      event.stopPropagation();
      setMode("read");
    }
    window.addEventListener("keydown", escape, true);
    return () => window.removeEventListener("keydown", escape, true);
  }, [mode, setMode]);

  if (mode === "edit" && review?.edit) return (
    <StoryboardEditor page={page} section={section} review={review} draft={editable ? draft : undefined}
      estimate={estimate} back={back} />
  );

  return (
    <div ref={content} inert={draft?.busy} className="flex min-h-0 flex-col">
      {navigation}
      {page.sections.length > 1 && (
        <nav aria-label="Cases de la planche" className={cn(
          "flex shrink-0 gap-2 overflow-x-auto border-b bg-muted/40 px-4 py-2 [scrollbar-width:thin]",
          mapped && "md:hidden",
        )}>
          {page.sections.map((item, index) => (
            <button type="button" key={index} aria-current={active === index || undefined}
              className="shrink-0 rounded-md border px-3 py-2 text-xs font-medium aria-current:border-primary aria-current:bg-accent aria-current:text-accent-foreground"
              onClick={() => setActive(index)}>
              {sectionName(item)}
            </button>
          ))}
        </nav>
      )}
      <div className="flex min-h-0 flex-1">
        {mapped && <PageMap page={page} active={active} jump={setActive} {...props} />}
        <section key={active} aria-label={title} className="studio-scroll-area min-w-0 flex-1 overflow-y-auto overscroll-contain wrap-anywhere">
          <div className="relative isolate space-y-5 p-4 sm:p-6">
            {selection && <AnnotationZone selection={selection} />}
            <div className="flex items-start justify-between gap-3">
              <h3 className={cn("py-1 text-base leading-6 font-semibold tracking-tight sm:text-lg", selection && "pr-6")}>
                {page.sections.length === 1 && section.group && section.number === 1
                  ? section.group.name
                  : [title, section?.group?.name !== title && section?.group?.name].filter(Boolean).join(" · ")}
              </h3>
              {!selection && review?.edit && (
                <Button type="button" variant="outline" className="rounded-md" onClick={() => setMode("edit")}>
                  <PencilLine aria-hidden="true" /> Modifier
                </Button>
              )}
            </div>
            {page.creation && (
              <p className="text-xs leading-5 text-muted-foreground">
                {describePageSettings({ ...page.creation, name: undefined })}
              </p>
            )}
            {omitted && !section.steps.some((step) => step.illustration && props.outputs[step.illustration - 1]) ? (
              <div inert={!!selection}><Omitted review={review} keys={keys} label={title} /></div>
            ) : section ? (
              <>
                {!!section.members?.length && <p className="text-sm text-muted-foreground">{section.members.join(" · ")}</p>}
                {section.steps.length ? (
                  <StoryboardSteps selection={selection} pageName={name} section={title} steps={section.steps} {...props} />
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {section.group ? "Regrouper les calques de la planche." : "Case vide"}
                  </p>
                )}
              </>
            ) : null}
            {draft && !selection && !!notes?.length && (
              <div className="space-y-2">
                {notes.map((note) => (
                  <p key={annotationKey(note)} tabIndex={-1}
                    ref={draft.focus && annotationKey(draft.focus) === annotationKey(note) ? draft.anchor : undefined}
                    className="rounded-md border-l-2 border-primary/70 bg-accent/65 px-3 py-2 text-xs leading-5 whitespace-pre-wrap text-accent-foreground">
                    <span className="block font-semibold">{note.label}</span>{note.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
      {draft && (selection || draft.notes.length > 0) ? (
        <StoryboardAnnotations draft={draft} selection={selection} close={close} />
      ) : children}
    </div>
  );
}
