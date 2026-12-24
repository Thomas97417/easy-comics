import { useLayoutEffect, useReducer, useRef, useState } from "react";
import type { Editor } from "@tiptap/core";
import { maxCardText, type CardBody } from "@my-better-t-app/backend/story-content";
import { createCardEditor, editorBody } from "@/lib/comic/story/editor";
import { CardToolbar } from "./card-toolbar";

type Props = { value: CardBody; onCommit: (body: CardBody) => void };

function sameBody(left: CardBody, right: CardBody) {
  return left === right || (typeof left !== "string" && typeof right !== "string" &&
    JSON.stringify(left) === JSON.stringify(right));
}

export default function CardEditor({ value, onCommit }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef<Editor | null>(null);
  const saved = useRef(value);
  const save = useRef(onCommit);
  const timer = useRef<number | undefined>(undefined);
  const [, refresh] = useReducer(n => n + 1, 0);
  const [warning, warn] = useState("");

  function commit() {
    if (timer.current === undefined || !current.current) return;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    const body = editorBody(current.current);
    if (sameBody(saved.current, body)) return;
    saved.current = body;
    save.current(body);
  }

  useLayoutEffect(() => { save.current = onCommit; }, [onCommit]);
  useLayoutEffect(() => {
    // Un enregistrement local conserve le curseur. Une annulation externe recharge aussi l’historique de saisie.
    if (current.current && sameBody(saved.current, value)) return;
    current.current?.destroy();
    window.clearTimeout(timer.current);
    timer.current = undefined;
    saved.current = value;
    warn("");
    current.current = createCardEditor({
      element: host.current!, value, refresh, warn, blur: commit,
      change() {
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(commit, 1500);
      },
    });
    refresh();
  }, [value]);
  useLayoutEffect(() => () => {
    commit();
    current.current?.destroy();
    current.current = null;
  }, []);

  const editor = current.current;
  const doc = editor?.state.doc;
  const length = doc?.textBetween(0, doc.content.size, "\n", "\n").length ?? 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between font-medium">
        <span>Contenu</span>
        <span className="text-[10px] text-muted-foreground tabular-nums">{length} / {maxCardText}</span>
      </div>
      <div className="overflow-hidden rounded-lg border border-transparent bg-muted hover:border-input focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/50">
        {editor && <CardToolbar editor={editor} commit={commit} />}
        <div className="relative text-[13px] leading-relaxed">
          {!length && !editor?.isActive("listItem") && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-2.5 top-2 text-muted-foreground">
              Que se passe-t-il ? Qu’est-ce qui change ?
            </span>
          )}
          <div ref={host} className="[&_.tiptap]:min-h-28 [&_.tiptap]:max-h-80 [&_.tiptap]:resize-y [&_.tiptap]:overflow-y-auto [&_.tiptap]:px-2.5 [&_.tiptap]:py-2 [&_.tiptap]:wrap-anywhere [&_.tiptap]:outline-none [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:list-disc [&_ul]:pl-5" />
        </div>
      </div>
      {warning && <p role="alert" className="text-[11px] text-destructive">{warning}</p>}
    </div>
  );
}
