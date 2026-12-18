import { ChevronDown, LetterText, Paintbrush, PenLine, Sparkles } from "lucide-react";
import { agentRoles, type AgentRole } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StudioMenu } from "../studio-controls";

export const roles = {
  general: { icon: Sparkles, hint: "Tous les outils de création" },
  writer: { icon: PenLine, hint: "Récit et dialogues, sans génération d’images" },
  illustrator: { icon: Paintbrush, hint: "Cadrage, illustration et retouche" },
  lettering: { icon: LetterText, hint: "Textes et bulles, sans génération d’images" },
} satisfies Record<AgentRole, { icon: typeof Sparkles; hint: string }>;

type Props = { role: AgentRole; disabled: boolean; choose: (value: AgentRole) => void };

export function RolePicker({ role, disabled, choose }: Props) {
  const Icon = roles[role].icon;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={<Button type="button" variant="ghost" size="sm" />}
        disabled={disabled}
        aria-label={`Rôle de l’agent · ${agentRoles[role]}`}
        className="ml-auto h-6 shrink-0 gap-1 rounded-md px-1.5 text-xs font-medium text-foreground"
      >
        <Icon aria-hidden="true" className="size-3.5 text-primary" />
        {agentRoles[role]}
        <ChevronDown aria-hidden="true" className="size-3 text-muted-foreground" />
      </DropdownMenuTrigger>
      <StudioMenu side="top" align="end" className="max-w-[calc(100vw-2rem)]">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">Rôle dans cette conversation</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={role} onValueChange={choose}>
            {(Object.keys(roles) as AgentRole[]).map((value) => {
              const { icon: Glyph, hint } = roles[value];
              return (
                <DropdownMenuRadioItem key={value} value={value} closeOnClick>
                  <Glyph aria-hidden="true" />
                  <span className="grid gap-0.5">
                    <span className="font-medium">{agentRoles[value]}</span>
                    <span className="text-[11px] text-muted-foreground">{hint}</span>
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </StudioMenu>
    </DropdownMenu>
  );
}
