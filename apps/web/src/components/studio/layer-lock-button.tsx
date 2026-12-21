import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { IconButton } from "./studio-controls";

type Props = {
  name: string;
  locked: boolean;
  inherited?: boolean;
  disabled?: boolean;
  large?: boolean;
  onToggle: () => void;
};

export function LayerLockButton({ name, locked, inherited, disabled, large, onToggle }: Props) {
  const Icon = locked ? LockKeyhole : LockKeyholeOpen;
  const action = inherited ? "Verrouillé par le groupe" : locked ? "Déverrouiller" : "Verrouiller";

  return (
    <IconButton
      label={`${action} · ${name}`}
      aria-pressed={locked}
      disabled={inherited || disabled}
      data-no-drag
      className={large ? "size-9 rounded-[9px] bg-muted hover:bg-border hover:text-foreground pointer-coarse:size-11" : "size-6"}
      onClick={onToggle}
    >
      <Icon aria-hidden="true" className={large ? "size-[17px]" : "size-3.5"} />
    </IconButton>
  );
}
