import type { ImageCommand } from "@my-better-t-app/backend/agent/commands";
import { ChevronRight } from "lucide-react";

export function StoryboardScene({ prompt, command }: { prompt: string; command: ImageCommand }) {
  // An author edit supersedes both the original synopsis and its visual notes.
  const unchanged = prompt.trim() === command.prompt;
  const scene = unchanged ? command.scene : undefined;
  const guide = unchanged && command.tool === "generateImage" ? command.continuity : undefined;
  const notes = guide ? [
    ...guide.characters.map(c => [c.name, c.appearance].filter(Boolean).join(" · ")),
    ...(guide.location ? [["Décor", guide.location.name, guide.location.appearance].filter(Boolean).join(" · ")] : []),
    ...(guide.references ?? []).map(ref => "Référence " + ref.number + " · " + ref.role),
    ...(guide.pages?.length ? ["Mémoire narrative · " + guide.pages.map(page => "p. " + page).join(", ")] : []),
  ] : [];
  if (!scene && !notes.length && prompt.length <= 220) return <p className="whitespace-pre-wrap">{prompt}</p>;
  return (
    <div className="space-y-1.5">
      {scene ? <p>{scene}</p> : <p className="line-clamp-3 group-has-[details[open]]/step:hidden">{prompt}</p>}
      <details className="group/prompt">
        <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-3.5 group-open/prompt:rotate-90" aria-hidden="true" />
          {notes.length ? "Prompt et repères de continuité" : "Prompt complet"}
        </summary>
        <div className="mt-1 space-y-2 rounded-lg bg-background p-3 text-[13px] leading-relaxed">
          <p className="whitespace-pre-wrap">{prompt}</p>
          {!!notes.length && (
            <ul className="space-y-1 border-t pt-2 text-xs leading-5 text-muted-foreground">
              {notes.map((line, i) => <li key={i}>{line}</li>)}
            </ul>
          )}
        </div>
      </details>
    </div>
  );
}
