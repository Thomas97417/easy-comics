import { LockKeyhole, LockKeyholeOpen } from "lucide-react";
import { IconButton } from "./studio-controls";

type Props = {
  name: string;
  locked: boolean;
  inherited?: boolean;
  disabled?: boolean;
  onToggle: () => void;
};

export function LayerLockButton({ name, locked, inherited, disabled, onToggle }: Props) {
  const Icon = locked ? LockKeyhole : LockKeyholeOpen;
  const action = inherited ? "Verrouillé par le groupe" : locked ? "Déverrouiller" : "Verrouiller";

  return (
    <IconButton
      label={`${action} · ${name}`}
      aria-pressed={locked}
      disabled={inherited || disabled}
      data-no-drag
      className="size-6"
      onClick={onToggle}
    >
      <Icon aria-hidden="true" className="size-3.5" />
    </IconButton>
  );
}
