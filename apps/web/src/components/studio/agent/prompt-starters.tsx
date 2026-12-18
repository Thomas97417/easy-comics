import { useRef, type RefObject } from "react";
import type { AgentRole } from "@my-better-t-app/backend/agent/models";
import { ChevronRight, Image, LayoutGrid, ListPlus, MessageCircle, ScanLine, Scissors, Type, Zap } from "lucide-react";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";

type Starter = { icon: typeof Image; label: string; prompt: string };

function starters(role: AgentRole, hasSelection: boolean): Starter[] {
  const panel = hasSelection ? "la case sélectionnée" : "la première case";
  const edit = hasSelection
    ? { icon: ScanLine, label: "Modifier la sélection", prompt: "Sur la sélection, " }
    : { icon: ScanLine, label: "Modifier une case", prompt: "Dans la case " };
  if (role === "writer") return [
    { icon: LayoutGrid, label: "Découper une scène", prompt: "Propose un découpage sans illustrations pour " },
    { icon: Scissors, label: "Diviser une case", prompt: `Découpe ${panel} en deux en diagonale, avec un espace de 16 px.` },
    { icon: MessageCircle, label: "Écrire un dialogue", prompt: "Écris un dialogue entre " },
    edit,
  ];
  if (role === "lettering") return [
    { icon: Type, label: "Créer un titre", prompt: "Ajoute un titre à la planche avec le texte " },
    { icon: Zap, label: "Créer une onomatopée", prompt: `Dans ${panel}, ajoute un « CRAC ! » rouge à contour noir qui dépasse du cadre.` },
    { icon: MessageCircle, label: "Vérifier les bulles", prompt: "Repère les bulles qui se chevauchent sur cette planche." },
    edit,
  ];
  return [
    {
      icon: LayoutGrid,
      label: "Créer une planche",
      prompt: "Crée une planche de 3 cases avec des dialogues. L’histoire se déroule ",
    },
    { icon: Image, label: "Générer une image", prompt: "Génère une illustration de " },
    {
      icon: Zap,
      label: "Dynamiser une case",
      prompt: `Dans ${panel}, ajoute des lignes de vitesse et une trame de points légère sur deux calques séparés. Garde les visages et les dialogues lisibles.`,
    },
    edit,
  ];
}

type Props = {
  role: AgentRole;
  hasSelection: boolean;
  busy?: boolean;
  choose: (prompt: string) => void;
};

export function PromptStarters({ role, hasSelection, busy, choose }: Props) {
  return (
    <section className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-5">
      <h2 className="comic-type section-title text-xl">Nouvelle demande</h2>
      <p className="mt-2 text-[13px] leading-5 text-pretty text-muted-foreground">
        {role === "writer" ? "Décrivez votre idée pour travailler le récit et les dialogues sans générer d’images."
          : role === "lettering" ? "Citez le texte ou indiquez la case à ajuster. Les illustrations seront conservées."
            : "Décrivez une scène ou partez d’un exemple. Pour une retouche, indiquez la case ou le calque à modifier."}
      </p>
      <ul className="mt-4 divide-y border-y">
        {starters(role, hasSelection).map(({ icon: Icon, label, prompt }) => (
          <li key={label}>
            <button
              type="button"
              disabled={busy}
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
  role,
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
        {starters(role, hasSelection).map(({ icon: Icon, label, prompt }) => (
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
