import { useContext, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAction } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { annotationKey } from "@my-better-t-app/backend/agent/annotations";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { wholePage, type StudioAnchor } from "@/lib/comic/agent/studio-annotations";
import { AnnotationTools } from "./tools";
import { AnnotationEditor } from "./editor";
import { MessageAnnotations } from "../message-annotations";
import { useStoryboardDraft, type StoryboardDraft } from "../use-storyboard-draft";
import { StudioAnnotationContext } from "./mode";
import { StudioPins } from "./pins";

export function GuestAnnotations({ editor }: { editor: ComicEditor }) {
  const transcribe = useAction(api.agent.dictation.transcribe);
  const draft = useStoryboardDraft(undefined, false, { draftKey: editor.draftKey, visible: true, transcribe });
  const batch = {
    notes: draft.notes,
    issue: "Connectez-vous à Trame pour envoyer vos annotations.",
    send: async () => false,
  };
  return (
    <TooltipProvider>
      {!!draft.notes.length && <MessageAnnotations notes={draft.notes} draft={draft} />}
      <StudioAnnotations draft={{ ...draft, batch }} />
    </TooltipProvider>
  );
}

// The selected chat owns the draft even when the inspector is showing properties.
// Its controls live outside the sidebar so they also work when it is hidden.
export function StudioAnnotations({ draft }: { draft: StoryboardDraft }) {
  const mode = useContext(StudioAnnotationContext);
  const [hideMarkers, setHidden] = useState(false);
  const anchors = useRef(new Map<string, StudioAnchor>());
  useLayoutEffect(() => {
    if (!mode?.active) setHidden(false);
    const keys = new Set(draft.notes.map(annotationKey));
    for (const key of anchors.current.keys()) if (!keys.has(key)) anchors.current.delete(key);
  }, [mode?.active, draft.notes]);

  if (!mode?.panel) return null;
  const { panel, page, pages, pick, setPick, finish, showChat } = mode;
  const scoped: StoryboardDraft = {
    ...draft,
    notes: draft.notes.filter((note) => note.studio),
    dictation: { ...draft.dictation, visible: true },
    annotate(target, text) {
      if (pick && text) anchors.current.set(annotationKey(target), pick.anchor);
      draft.annotate(target, text);
    },
  };
  const selection = {
    draft: scoped, targets: [wholePage(page)], hideMarkers, finish,
    toggleMarkers: () => setHidden((hidden) => !hidden),
  };
  const box = pick?.anchor.element.getBoundingClientRect();
  return createPortal(
    <>
      {!hideMarkers && <StudioPins root={panel} notes={draft.notes} pages={pages}
        anchors={anchors.current} select={setPick} />}
      {pick && box && (
        <AnnotationEditor key={annotationKey(pick.target)} draft={scoped} target={pick.target}
          onDismiss={() => setPick(undefined)}
          trigger={
            <button type="button" aria-label={"Cibler · " + pick.target.label}
              className="fixed z-40 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full rounded-bl-none border-2 border-white bg-brand shadow-md"
              style={{ left: box.left + pick.anchor.x * box.width, top: box.top + pick.anchor.y * box.height }} />
          } />
      )}
      <AnnotationTools draft={scoped} selection={selection} close={showChat} />
    </>,
    document.body,
  );
}
