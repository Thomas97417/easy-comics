type Shortcut = {
  label: string;
  key: string;
  keyLabel?: string;
  alternate?: string;
  modifier?: "command" | "alt";
  shift?: boolean;
};

export const layerShortcuts = {
  selectAll: { label: "Sélectionner tous les calques", key: "A", modifier: "command" },
  copy: { label: "Copier la sélection", key: "C", modifier: "command" },
  paste: { label: "Coller la sélection", key: "V", modifier: "command" },
  group: { label: "Grouper la sélection", key: "G", modifier: "command" },
  ungroup: {
    label: "Dissocier les groupes sélectionnés",
    key: "G",
    modifier: "command",
    shift: true,
  },
  duplicate: { label: "Dupliquer la sélection", key: "D", modifier: "command" },
  remove: {
    label: "Supprimer la sélection",
    key: "Delete",
    keyLabel: "Suppr",
    alternate: "Backspace",
  },
  lock: {
    label: "Verrouiller ou déverrouiller la sélection",
    key: "L",
    modifier: "command",
    shift: true,
  },
  collapse: { label: "Replier tous les groupes", key: "ArrowUp", keyLabel: "↑", modifier: "alt" },
  expand: { label: "Déplier tous les groupes", key: "ArrowDown", keyLabel: "↓", modifier: "alt" },
} as const satisfies Record<string, Shortcut>;

export type LayerActionName = keyof typeof layerShortcuts;

export function matchLayerShortcut(event: KeyboardEvent) {
  const key = event.key.toLowerCase();
  return (Object.keys(layerShortcuts) as LayerActionName[]).find((name) => {
    const shortcut: Shortcut = layerShortcuts[name];
    return (
      (key === shortcut.key.toLowerCase() || key === shortcut.alternate?.toLowerCase()) &&
      (event.ctrlKey || event.metaKey) === (shortcut.modifier === "command") &&
      event.altKey === (shortcut.modifier === "alt") &&
      event.shiftKey === !!shortcut.shift
    );
  });
}

export function shortcutText({ key, keyLabel, modifier, shift }: Shortcut) {
  return [
    modifier === "command" ? "Ctrl / Cmd" : modifier === "alt" && "Alt",
    shift && "Maj",
    keyLabel ?? key,
  ]
    .filter(Boolean)
    .join(" + ");
}

export function ariaShortcut({ key, modifier, shift, alternate }: Shortcut) {
  const binding = shift ? `Shift+${key}` : key;
  if (modifier === "command") return `Control+${binding} Meta+${binding}`;
  if (modifier === "alt") return `Alt+${binding}`;
  return alternate ? `${binding} ${alternate}` : binding;
}
