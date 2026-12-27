import { Pencil } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const labels = {
  layer: ["Nom du calque", "Renommer le calque"],
  group: ["Nom du groupe", "Renommer le groupe"],
  page: ["Nom de la page", "Renommer la page"],
  sequence: ["Nom de la séquence", "Renommer la séquence"],
};

type Props = {
  target: keyof typeof labels;
  name: string;
  locked?: boolean;
  onRename: (name: string) => void;
};

export function PropertyName({ target, name, locked, onRename }: Props) {
  const [editing, setEditing] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const [field, action] = labels[target];
  if (locked) return <p className="truncate leading-7" title={name}>{name}</p>;

  if (editing) {
    return (
      <Input
        autoFocus
        aria-label={field}
        defaultValue={name}
        className="h-7 rounded-md bg-muted px-2 text-base font-semibold md:text-base pointer-coarse:h-11"
        onFocus={(event) => event.currentTarget.select()}
        onBlur={(event) => {
          setEditing(false);
          const next = event.currentTarget.value.trim();
          if (next && next !== name) onRename(next);
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || (event.key !== "Escape" && event.key !== "Enter")) return;
          event.preventDefault();
          if (event.key === "Escape") event.currentTarget.value = name;
          event.currentTarget.blur();
          requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
        }}
      />
    );
  }
  return (
    <Button
      ref={trigger}
      type="button"
      variant="ghost"
      aria-label={`${action} · ${name}`}
      title={name}
      className="relative flex h-7 max-w-full gap-2 rounded-md border-0 px-0 text-base font-semibold tracking-tight @max-[17rem]/inspector:gap-1.5 @max-[17rem]/inspector:text-sm hover:bg-transparent dark:hover:bg-transparent pointer-coarse:after:absolute pointer-coarse:after:-inset-y-2 pointer-coarse:after:inset-x-0"
      onClick={() => setEditing(true)}
    >
      <span className="truncate">{name}</span>
      <Pencil aria-hidden="true" className="size-[13px] text-muted-foreground group-hover/button:text-primary" />
    </Button>
  );
}
