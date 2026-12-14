import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { clamp } from "@/lib/comic/geometry";
import { cn } from "@/lib/utils";

type Props = {
  orientation: "horizontal" | "vertical";
  label: string;
  controls: string;
  min: number;
  max: number;
  value: number;
  onResize: (value: number) => void;
  reverse?: boolean;
  className: string;
};

const keyboardStep = 16;

export function StudioResizeHandle({
  orientation, label, controls, min, max, value, onResize, reverse, className,
}: Props) {
  const drag = useRef<{ pointerId: number; position: number; value: number }>(null);
  const [resizing, setResizing] = useState(false);
  const vertical = orientation === "vertical";
  const direction = reverse ? -1 : 1;
  const disabled = min === max;
  const position = (event: PointerEvent<HTMLDivElement>) => vertical ? event.clientX : event.clientY;

  function resize(next: number) {
    const size = clamp(Math.round(next), min, max);
    if (size !== value) onResize(size);
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (disabled || drag.current || !event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, position: position(event), value };
    setResizing(true);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    resize(drag.current.value + direction * (position(event) - drag.current.position));
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
  }

  function keyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const forward = vertical ? "ArrowRight" : "ArrowDown";
    const backward = vertical ? "ArrowLeft" : "ArrowUp";
    switch (event.key) {
      case forward: resize(value + direction * keyboardStep); break;
      case backward: resize(value - direction * keyboardStep); break;
      case "Home": resize(min); break;
      case "End": resize(max); break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div
      role="separator"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-controls={controls}
      aria-orientation={orientation}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-valuetext={`${value} pixels`}
      aria-disabled={disabled || undefined}
      data-resizing={resizing ? "" : undefined}
      className={cn(
        "z-10 touch-none select-none focus-visible:outline-none aria-disabled:pointer-events-none",
        "before:pointer-events-none before:absolute before:bg-brand/60 before:opacity-0 hover:before:opacity-100 focus-visible:before:opacity-100 data-resizing:before:opacity-100",
        "after:pointer-events-none after:absolute after:rounded-full after:bg-input hover:after:bg-brand focus-visible:after:bg-brand data-resizing:after:bg-brand",
        vertical
          ? "cursor-col-resize before:inset-y-0 before:w-px after:top-1/2 after:h-7 after:w-[3px] after:-translate-y-1/2"
          : "cursor-row-resize before:inset-x-0 before:top-1/2 before:h-px after:top-1/2 after:left-1/2 after:h-[3px] after:w-7 after:-translate-1/2",
        className,
      )}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onKeyDown={keyDown}
    />
  );
}
