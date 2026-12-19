import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lib/comic/geometry";

export type NumberFieldOptions = {
  value: number;
  min?: number;
  max?: number;
  disabled?: boolean;
  onCommit: (value: number) => void;
  onPreview?: (value: number | null) => void;
};

type Drag = {
  pointerId: number;
  x: number;
  offset: number;
  original: number;
  current: number;
  next?: number;
  preview?: NumberFieldOptions["onPreview"];
};

// Tolérer un léger mouvement au clic, quel que soit le pas.
const threshold = 3;

export function useNumberField({ value, min = -Infinity, max = Infinity, disabled, onCommit, onPreview }: NumberFieldOptions) {
  const [draft, setDraft] = useState<string | null>(null);
  const [preview, setPreview] = useState<number>();
  const drag = useRef<Drag | null>(null);
  const normalize = (number: number) => clamp(Math.round(number), min, max);

  function cancel() {
    const active = drag.current;
    drag.current = null;
    if (active?.next !== undefined) {
      active.preview?.(null);
      setPreview(undefined);
    }
  }

  useLayoutEffect(() => cancel, [disabled]);

  function start(event: PointerEvent<HTMLInputElement>) {
    if (disabled || drag.current || !event.isPrimary || event.button !== 0 || event.pointerType === "touch") return;
    const input = event.currentTarget;
    drag.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      offset: 0,
      original: value,
      current: draft !== null && Number.isFinite(input.valueAsNumber) ? normalize(input.valueAsNumber) : value,
      preview: onPreview,
    };
    input.setPointerCapture(event.pointerId);
    if (input !== input.ownerDocument.activeElement) {
      event.preventDefault();
      input.focus({ preventScroll: true });
      input.select();
    }
  }

  function move(event: PointerEvent<HTMLInputElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const dx = Math.round(event.clientX - active.x);
    const offset = Math.sign(dx) * Math.max(0, Math.abs(dx) - threshold);
    // Maj ne modifie que le déplacement depuis le dernier événement.
    const delta = (offset - active.offset) * (event.shiftKey ? 10 : 1);
    if (!delta) return;
    active.offset = offset;
    active.current = clamp(active.current + delta, min, max);
    const next = active.current === active.original ? active.original : normalize(active.current);
    if (next === active.next) return;
    active.next = next;
    setPreview(next);
    active.preview?.(next === active.original ? null : next);
  }

  function finish(event: PointerEvent<HTMLInputElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (active.next !== undefined) {
      // Garder le geste actif pendant la perte de focus pour éviter une double validation.
      event.currentTarget.blur();
      setDraft(null);
      if (active.next !== active.original) onCommit(active.next);
    }
    cancel();
  }

  function interrupt(event: PointerEvent<HTMLInputElement>) {
    if (drag.current?.pointerId === event.pointerId) cancel();
  }

  function blur() {
    if (drag.current?.next === undefined && draft?.trim() && !disabled) {
      const number = Number(draft);
      const next = normalize(number);
      if (Number.isFinite(number) && next !== value) onCommit(next);
    }
    cancel();
    setDraft(null);
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (drag.current?.next !== undefined) {
      event.preventDefault();
      if (event.key === "Escape") {
        event.stopPropagation();
        cancel();
      }
      return;
    }
    if (event.key === "Enter") event.currentTarget.blur();
    if (event.key === "Escape") setDraft(null);
  }

  return {
    value: preview !== undefined ? Number(preview.toFixed(2)) : draft ?? Number(value.toFixed(2)),
    "data-dragging": preview !== undefined ? "" : undefined,
    onPointerDown: start,
    onPointerMove: move,
    onPointerUp: finish,
    onPointerCancel: interrupt,
    onLostPointerCapture: interrupt,
    onBlur: blur,
    onKeyDown: keyDown,
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setDraft(event.currentTarget.value),
    onDragStart: (event: React.DragEvent<HTMLInputElement>) => event.preventDefault(),
  };
}
