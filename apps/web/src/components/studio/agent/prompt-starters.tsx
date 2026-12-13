import { useRef, type RefObject } from "react";
import { ChevronRight, Image, LayoutGrid, ListPlus, ScanLine } from "lucide-react";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";

const starters = [
  {
    icon: LayoutGrid,
    label: "Créer une planche",
    prompt: "Crée une planche de 3 cases avec des dialogues. L’histoire se déroule ",
  },
  { icon: Image, label: "Générer une image", prompt: "Génère une illustration de " },
  { icon: ScanLine, label: "Modifier la sélection", prompt: "Sur la sélection, ", needsSelection: true },
];

type Props = {
  hasSelection: boolean;
  busy?: boolean;
  choose: (prompt: string) => void;
};

export function PromptStarters({ hasSelection, busy, choose }: Props) {
  return (
    <section className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5">
      <h2 className="comic-type section-title text-xl">Nouvelle demande</h2>
      <p className="mt-2 text-[13px] leading-5 text-pretty text-muted-foreground">
        Décrivez une scène ou partez d’un exemple. Pour une retouche, sélectionnez un calque sur le canevas.
      </p>
      <ul className="mt-4 divide-y border-y">
        {starters.map(({ icon: Icon, label, prompt, needsSelection }) => (
          <li key={label}>
            <button
              type="button"
              disabled={busy || (needsSelection && !hasSelection)}
              onClick={() => choose(prompt)}
              className="group flex min-h-10 w-full items-center gap-2.5 px-1.5 text-left text-[13px] font-semibold enabled:hover:bg-accent enabled:hover:text-accent-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:text-muted-foreground disabled:opacity-65"
            >
              <Icon
                aria-hidden="true"
                className="size-4 shrink-0 text-muted-foreground group-enabled:group-hover:text-primary"
              />
              <span className="flex-1">{label}</span>
              <ChevronRight
                aria-hidden="true"
                className="size-3.5 shrink-0 text-muted-foreground group-disabled:invisible"
              />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PromptMenu({
  hasSelection,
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
        {starters.map(({ icon: Icon, label, prompt, needsSelection }) => (
          <DropdownMenuItem
            key={label}
            disabled={needsSelection && !hasSelection}
            onClick={() => choose(prompt)}
          >
            <Icon aria-hidden="true" /> {label}
          </DropdownMenuItem>
        ))}
      </StudioMenu>
    </DropdownMenu>
  );
}
