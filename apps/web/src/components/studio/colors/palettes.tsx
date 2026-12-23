import { Check, Minus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ColorPreferences, Palette } from "@/lib/comic/color-preferences";
import { colorPalettes } from "@/lib/comic/colors";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";

type Selection = { color?: string; select: (color: string) => void };

export function Swatches({ colors, color, select }: Selection & { colors: string[] }) {
  return (
    <div className="grid grid-cols-8 gap-1">
      {colors.map(hex => (
        <button key={hex} type="button" aria-pressed={hex === color} aria-label={hex.toUpperCase()}
          title={hex.toUpperCase()} style={{ backgroundColor: hex }} onClick={() => select(hex)}
          className="aspect-square cursor-pointer rounded-md border border-foreground/10 outline-offset-1 hover:outline-1 focus-visible:outline-2 aria-pressed:ring-2 aria-pressed:ring-foreground aria-pressed:ring-offset-1 aria-pressed:ring-offset-popover" />
      ))}
    </div>
  );
}

type Props = Selection & {
  preferences: ColorPreferences;
  save: (patch: Partial<ColorPreferences>) => void;
  used: string[];
};

function PaletteGroup({ label, palettes }: { label: string; palettes: Palette[] }) {
  if (!palettes.length) return null;
  return (
    <SelectGroup>
      <SelectLabel className="py-1.5 text-[11px] font-medium">{label}</SelectLabel>
      {palettes.map(({ name }) => (
        <SelectItem key={name} value={name} className="cursor-pointer rounded-md">
          <span className="truncate">{name}</span>
        </SelectItem>
      ))}
    </SelectGroup>
  );
}

export function Palettes({ color, select, preferences, save, used }: Props) {
  const { palettes, selected } = preferences;
  const [mode, setMode] = useState<"new" | "rename" | "delete">();
  const [name, setName] = useState("");
  const presets = [...colorPalettes, { name: "Cette page", colors: used }];
  const active = palettes.find(item => item.name === selected);
  const current = active ?? presets.find(item => item.name === selected) ?? presets[0];
  const included = color && current.colors.includes(color);
  const trimmed = name.trim();
  const duplicate = [...presets, ...palettes].some(item =>
    !(mode === "rename" && item === active) && item.name.toLowerCase() === trimmed.toLowerCase());
  const invalid = mode !== "delete" && (!trimmed || duplicate || (mode === "new" && !color));

  function update(palette: Palette) {
    save({ selected: palette.name, palettes: palettes.map(item => item === active ? palette : item) });
  }

  function confirm() {
    if (invalid) return;
    if (mode === "delete") {
      save({ selected: undefined, palettes: palettes.filter(item => item !== active) });
    } else if (mode === "rename") {
      update({ ...current, name: trimmed });
    } else if (color) {
      save({ selected: trimmed, palettes: [...palettes, { name: trimmed, colors: [color] }] });
    }
    setMode(undefined);
  }

  return (
    <section className="space-y-2 border-t pt-2.5" aria-label="Palettes de couleurs">
      <div className="flex items-center justify-between gap-1">
        <h4 className="font-semibold">Palettes</h4>
        {!mode && (
          <Button size="sm" variant="ghost" className="h-6 rounded-md text-[11px]" type="button" disabled={!color}
            onClick={() => { setName(""); setMode("new"); }}>
            <Plus /> Nouvelle palette
          </Button>
        )}
      </div>
      {mode && (
        <div className="space-y-1.5 rounded-lg bg-muted p-2">
          {mode === "delete" ? <p className="wrap-anywhere">Supprimer la palette « {current.name} » ?</p> : (
            <Input autoFocus maxLength={50} placeholder="Nom de la palette" aria-label="Nom de la palette"
              value={name} onChange={event => setName(event.currentTarget.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  confirm();
                }
              }} className="h-8 rounded-md bg-background text-xs" />
          )}
          {mode === "new" && <p className="text-[11px] text-muted-foreground">La couleur actuelle sera la première nuance.</p>}
          {mode !== "delete" && duplicate &&
            <p className="text-[11px] text-destructive">Ce nom est déjà utilisé.</p>}
          <div className="flex justify-end gap-1">
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode(undefined)}><X /> Annuler</Button>
            <Button type="button" size="sm" className="rounded-md" variant={mode === "delete" ? "destructive" : "default"}
              disabled={invalid} onClick={confirm}>
              <Check /> {mode === "delete" ? "Supprimer" : mode === "new" ? "Créer" : "Renommer"}
            </Button>
          </div>
        </div>
      )}
      {!mode && (
        <div className="flex items-center gap-1">
          <Select value={current.name} onValueChange={name => { if (name) save({ selected: name }); }}>
            <SelectTrigger aria-label="Palette de couleurs" className="min-w-0 flex-1 cursor-pointer rounded-md bg-muted">
              <SelectValue className="min-w-0"><span className="truncate">{current.name}</span></SelectValue>
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} className="rounded-lg p-1 shadow-lg">
              <PaletteGroup label="Atelier" palettes={presets} />
              <PaletteGroup label="Mes palettes" palettes={palettes} />
            </SelectContent>
          </Select>
          {active && <>
            <IconButton label="Renommer la palette" onClick={() => { setName(active.name); setMode("rename"); }}><Pencil /></IconButton>
            <IconButton label="Supprimer la palette" onClick={() => setMode("delete")}><Trash2 /></IconButton>
          </>}
        </div>
      )}
      <Swatches color={color} select={select} colors={current.colors} />
      {active && !mode && color && (
        <Button type="button" size="sm" variant="outline" className={cn("w-full rounded-md text-[11px]", included && "text-muted-foreground")}
          onClick={() => update({ ...active, colors: included ? active.colors.filter(c => c !== color) : [...active.colors, color] })}>
          {included ? <Minus /> : <Plus />}
          {included ? "Retirer cette couleur" : "Ajouter cette couleur"}
        </Button>
      )}
    </section>
  );
}
