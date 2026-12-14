import { ChevronDown, MessageSquare } from "lucide-react";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { bubblePresets } from "@/lib/comic/bubbles/presets";
import type { BubblePresetId } from "@/lib/comic/bubbles/presets";
import { IconButton, StudioMenu } from "../studio-controls";
import { BubblePreview } from "./bubble-preview";

export function BubbleToolbar({ onAdd, disabled }: { onAdd: (preset?: BubblePresetId) => void; disabled?: boolean }) {
  return (
    <div className="flex shrink-0 items-center">
      <IconButton label="Ajouter une bulle" className="size-7 sm:size-8" disabled={disabled} onClick={() => onAdd()}>
        <MessageSquare />
      </IconButton>
      <DropdownMenu disabled={disabled}>
        <DropdownMenuTrigger
          render={
            <IconButton label="Choisir un modèle de bulle" className="h-7 w-5 sm:h-8">
              <ChevronDown className="size-3" />
            </IconButton>
          }
        />
        <StudioMenu side="top">
          {bubblePresets.map(({ id, name, appearance }) => (
            <DropdownMenuItem key={id} onClick={() => onAdd(id)}>
              <BubblePreview appearance={appearance} className="h-5 w-10 shrink-0" />
              {name}
            </DropdownMenuItem>
          ))}
        </StudioMenu>
      </DropdownMenu>
    </div>
  );
}
