import { useRef, type RefObject } from "react";
import { ListPlus, MessagesSquare } from "lucide-react";
import type { PromptExample } from "./prompt-examples";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";

type Props = {
  examples: PromptExample[];
  project?: string;
  busy?: boolean;
  choose: (prompt: string) => void;
};

export function PromptStarters({ examples, busy, choose, project }: Props) {
  return (
    <section className="studio-scroll-area flex min-h-0 flex-1 flex-col items-center overflow-y-auto overscroll-contain px-4 py-6 text-center [scrollbar-gutter:auto]">
      <div className="my-auto w-full max-w-3xl">
        <MessagesSquare aria-hidden="true" className="mx-auto mb-5 size-10 stroke-[1.4] text-primary" />
        <h2 className="text-[22px] leading-tight font-medium tracking-tight text-balance wrap-anywhere @min-[600px]/chat:text-[28px]">
          Que voulez-vous créer{project && project !== "Sans titre" ? <> pour <span className="text-primary">{project}</span></> : ""} ?
        </h2>
        <ul className="mx-auto mt-6 flex max-w-sm flex-wrap justify-center gap-2 @min-[760px]/chat:max-w-none">
          {examples.map(({ icon: Icon, label, prompt }) => (
            <li key={label}>
              <button
                type="button"
                disabled={busy}
                onClick={() => choose(prompt)}
                className="flex min-h-9 items-center gap-2 rounded-full border px-3.5 text-[13px] font-medium text-muted-foreground enabled:hover:bg-muted enabled:hover:text-foreground disabled:opacity-50"
              >
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function PromptMenu({
  examples,
  busy,
  choose,
  field,
}: Props & { field: RefObject<HTMLTextAreaElement | null> }) {
  const focusField = useRef(false);
  return (
    <DropdownMenu
      onOpenChange={(open, details) => {
        focusField.current = !open && details.reason === "item-press";
      }}
    >
      <ActionTooltip description="Exemples de demande" disabled={busy}>
        <DropdownMenuTrigger
          disabled={busy}
          render={<IconButton label="Exemples de demande" title={undefined} />}
        >
          <ListPlus aria-hidden="true" />
        </DropdownMenuTrigger>
      </ActionTooltip>
      <StudioMenu
        align="start"
        side="top"
        finalFocus={() => (focusField.current ? (field.current ?? true) : true)}
      >
        {examples.map(({ icon: Icon, label, prompt }) => (
          <DropdownMenuItem
            key={label}
            onClick={() => choose(prompt)}
          >
            <Icon aria-hidden="true" /> {label}
          </DropdownMenuItem>
        ))}
      </StudioMenu>
    </DropdownMenu>
  );
}
