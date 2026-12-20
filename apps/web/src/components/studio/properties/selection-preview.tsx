import type { LayerEntry } from "@/lib/comic/model";
import { LayerThumbnail } from "../layer-thumbnail";

type Subject = LayerEntry | "selection" | "page" | "sequence";

const illustrations = {
  bubble: (
    <>
      <path d="M17 38C10 35 6 30 6 24 6 14 16 8 29 8S51 14 51 24C51 34 41 40 29 40L26 40Q22 45 12 47Q16 43 17 38Z" />
      <g fill="currentColor" stroke="none">
        <circle cx="21" cy="24" r="2.1" />
        <circle cx="28.5" cy="24" r="2.1" />
        <circle cx="36" cy="24" r="2.1" />
      </g>
    </>
  ),
  text: <path d="M10 10H46L47 22H42L39 16H33V39L39 40V45H17V40L23 39V16H17L14 22H9Z" />,
  sound: (
    <>
      <path d="M26 9 32 15 43 6 41 20 52 19 43 30 51 38 37 37 36 49 26 41 13 48 16 36 4 35 14 25 6 14 21 17Z" />
      <path fill="currentColor" d="M28 18H33L29 29H27Z" />
      <circle cx="27" cy="34" r="1.5" fill="currentColor" />
    </>
  ),
  effect: (
    <>
      <path d="M28 6H44L32 23H45L15 49 23 31H11Z" />
      <path d="M7 17H15M8 23H12M40 38H48M36 43H41" />
    </>
  ),
  panel: (
    <>
      <path d="M8 11H48V42H8Z" />
      <path d="M14 36 25 23 32 31 37 26 43 36Z" fill="currentColor" />
      <circle cx="38" cy="19" r="2.5" fill="currentColor" />
    </>
  ),
  group: (
    <>
      <path d="M7 40V12H22L27 17H46V40Z" />
      <path d="M7 42 13 22H51L45 42Z" />
    </>
  ),
  selection: (
    <>
      <path d="M8 24 28 15 48 24V37L28 46 8 37Z" />
      <path d="M8 30 28 39 48 30M8 24 28 33 48 24" fill="none" />
      <path d="M8 18 28 9 48 18 28 27Z" />
    </>
  ),
  page: <path d="M13 7H43V46H13ZM13 23H43M29 23 24 46" />,
  sequence: <path d="M17 5H39V48H17ZM17 18H39M17 34H39" />,
};

export function SelectionPreview({ subject }: { subject: Subject }) {
  if (typeof subject !== "string" && subject.kind === "image") {
    return <LayerThumbnail layer={subject} className="size-13 rounded-[11px]" />;
  }
  const kind = typeof subject === "string" ? subject
    : subject.kind === "text" && subject.sound ? "sound" : subject.kind;
  return (
    <span
      aria-hidden="true"
      className="grid size-13 shrink-0 place-items-center overflow-hidden rounded-[11px] text-[#1c1715] inset-ring inset-ring-white/15"
      style={{ background: "radial-gradient(circle,#73280d36 .75px,transparent 1px) 0 0/4px 4px, linear-gradient(140deg,#ffc898,#ff754c)" }}
    >
      <svg
        viewBox="0 0 56 56"
        fill="#fffdf7"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinejoin="round"
        strokeLinecap="round"
        className="size-[95%] drop-shadow-[1px_2px_0_currentColor]"
      >
        <g transform="rotate(-8 28 28)">{illustrations[kind]}</g>
      </svg>
    </span>
  );
}
