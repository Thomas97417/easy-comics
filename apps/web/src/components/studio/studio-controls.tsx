import type { ComponentProps } from "react";
import { ChevronDown, ChevronUp, Image, MessageSquare, Square, Type, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenuContent, DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { LayerKind } from "@/lib/comic/model";
import { cn } from "@/lib/utils";

type IconButtonProps = ComponentProps<typeof Button> & { label: string };

export function IconButton({ label, className, ...props }: IconButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      title={label}
      aria-label={label}
      className={cn(
        "cursor-pointer rounded-md text-muted-foreground hover:bg-accent hover:text-primary aria-pressed:bg-accent aria-pressed:text-primary",
        className,
      )}
      {...props}
    />
  );
}

export function StudioMenu({ className, ...props }: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      sideOffset={7}
      className={cn(
        "w-max min-w-40 rounded-lg p-1.5 shadow-lg [&_[role^=menuitem]]:cursor-pointer [&_[role^=menuitem]]:rounded-md",
        className,
      )}
      {...props}
    />
  );
}

export function MoveMenuItems({
  index,
  count,
  disabled,
  onMove,
}: {
  index: number;
  count: number;
  disabled?: boolean;
  onMove: (step: -1 | 1) => void;
}) {
  return (
    <>
      <DropdownMenuItem disabled={disabled || index === 0} onClick={() => onMove(-1)}>
        <ChevronUp /> Monter d’un rang
      </DropdownMenuItem>
      <DropdownMenuItem disabled={disabled || index === count - 1} onClick={() => onMove(1)}>
        <ChevronDown /> Descendre d’un rang
      </DropdownMenuItem>
    </>
  );
}

export const LayerIcons = {
  image: Image,
  text: Type,
  bubble: MessageSquare,
  panel: Square,
  effect: Zap,
} satisfies Record<LayerKind, typeof Image>;
