import { useLayoutEffect, type RefObject } from "react";
import { Textarea } from "@/components/ui/textarea";
import { maxRequestLength } from "@my-better-t-app/backend/agent/annotations";

type Props = {
  ref: RefObject<HTMLTextAreaElement | null>;
  contextId: string;
  revising?: boolean;
  canSend: boolean;
  text: string;
  onChange: (text: string) => void;
};

function fitContent(field: HTMLTextAreaElement) {
  if (!field.clientWidth) return;
  const top = field.scrollTop;
  field.style.height = "auto";
  field.style.height = `${field.scrollHeight}px`;
  field.scrollTop = top;
}

export function MessageField({ ref, contextId, revising, canSend, text, onChange }: Props) {
  // Browsers without field-sizing also need to reflow drafts when the sidebar is resized or reopened.
  useLayoutEffect(() => {
    const field = ref.current;
    if (!field || window.CSS?.supports("field-sizing", "content") || typeof ResizeObserver === "undefined") return;
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (field.clientWidth === width) return;
      width = field.clientWidth;
      fitContent(field);
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [ref]);

  useLayoutEffect(() => {
    if (ref.current && !window.CSS?.supports("field-sizing", "content")) fitContent(ref.current);
  }, [ref, text]);

  return (
    <Textarea
      ref={ref}
      aria-label="Message à l’agent"
      aria-describedby={contextId}
      rows={1}
      placeholder={revising ? "Proposez une modification au découpage…" : "Décrivez votre demande…"}
      value={text}
      onChange={(event) => onChange(event.target.value)}
      maxLength={maxRequestLength}
      className="block field-sizing-content max-h-[min(35dvh,21.25rem)] min-h-14 resize-none overflow-y-auto overscroll-contain rounded-none border-0 bg-transparent px-4 py-3.5 text-sm leading-[1.5] dark:bg-transparent [scrollbar-width:thin] focus-visible:ring-0"
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (canSend) event.currentTarget.form?.requestSubmit();
        }
      }}
    />
  );
}
