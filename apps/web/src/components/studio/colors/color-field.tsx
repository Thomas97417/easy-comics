import { Check, ChevronDown, Pipette, Star } from "lucide-react";
import { useContext, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { readColorPreferences, saveColorPreferences, type ColorPreferences } from "@/lib/comic/color-preferences";
import { hexColor, pageColors } from "@/lib/comic/colors";
import { ProjectTabContext } from "../projects/project-tab";
import { IconButton } from "../studio-controls";
import { ColorPageContext } from "./color-page";
import { Eyedropper } from "./eyedropper";
import { Palettes, Swatches } from "./palettes";

type Props = {
  label: string;
  value: string;
  disabled?: boolean;
  onCommit: (color: string) => void;
};

export function ColorField({ label, value, disabled, onCommit }: Props) {
  const [open, setOpen] = useState(false);
  const beside = open && window.innerWidth >= 768;
  return (
    // Garder les repères de focus du popover hors des espacements « space-y » du parent.
    <span className="@container/swatch flex min-w-0">
      <Popover open={open && !disabled} onOpenChange={setOpen}>
        <PopoverTrigger aria-label={label} title={label} disabled={disabled}
          render={<Button type="button" variant="ghost"
            className="h-8 w-full min-w-0 cursor-pointer justify-start gap-1.5 rounded-[7px] bg-muted px-2 text-[10px] font-medium text-muted-foreground @max-[112px]/swatch:gap-1 @max-[112px]/swatch:px-1.5" />}>
          <span className="size-4 shrink-0 rounded-[4px] border border-foreground/10" style={{ backgroundColor: value }} />
          <span className="truncate">{value.toUpperCase()}</span>
          <ChevronDown className="ml-auto size-3 @max-[102px]/swatch:hidden" />
        </PopoverTrigger>
        <PopoverContent side={beside ? "left" : "bottom"} align={beside ? "center" : "end"} sideOffset={7}
          className="max-h-[min(90dvh,var(--available-height))] w-72 max-w-[calc(100vw-1rem)] gap-0 overflow-hidden rounded-xl p-0 shadow-xl">
          {open && !disabled && <ColorPicker label={label} value={value}
            onCommit={color => {
              if (color !== value.toLowerCase()) onCommit(color);
              setOpen(false);
            }} />}
        </PopoverContent>
      </Popover>
    </span>
  );
}

function ColorPicker({ label, value, onCommit }: Props) {
  const ownerId = useContext(ProjectTabContext)?.ownerId;
  const page = useContext(ColorPageContext);
  const used = useMemo(() => page ? pageColors(page) : [], [page]);
  const [preferences, setPreferences] = useState(() => readColorPreferences(ownerId));
  const [input, setInput] = useState(hexColor(value) ?? "#000000");
  const [picking, setPicking] = useState(false);
  const valid = hexColor(input);
  const color = valid ?? hexColor(value) ?? "#000000";
  const { favorites, recent } = preferences;
  const favorite = favorites.includes(color);

  function save(patch: Partial<ColorPreferences>) {
    const next = { ...preferences, ...patch };
    setPreferences(next);
    saveColorPreferences(next, ownerId);
  }
  function apply() {
    if (!valid) return;
    save({ recent: [color, ...recent.filter(c => c !== color)].slice(0, 8) });
    onCommit(color);
  }

  return (
    <>
      <div className="studio-scroll-area space-y-3 overflow-y-auto overscroll-contain p-3">
        <PopoverTitle className="text-xs">{label}</PopoverTitle>
        <div className="flex items-center gap-1.5">
          <label className="relative size-8 shrink-0 overflow-hidden rounded-md border focus-within:ring-2 focus-within:ring-ring"
            title="Couleur personnalisée" style={{ backgroundColor: color }}>
            <input type="color" aria-label="Couleur personnalisée" value={color}
              className="absolute inset-0 size-full cursor-pointer opacity-0" onChange={event => setInput(event.target.value)} />
          </label>
          <Input aria-label="Code hexadécimal" aria-invalid={!valid} className="h-8 min-w-0 rounded-md font-mono text-xs uppercase"
            maxLength={7} value={input} onChange={event => setInput(event.target.value)}
            onKeyDown={event => {
              if (event.key === "Enter") { event.preventDefault(); apply(); }
            }} />
          {page && <IconButton label="Pipette" onClick={() => setPicking(true)}><Pipette /></IconButton>}
          <IconButton label={favorite ? "Retirer des favoris" : "Ajouter aux favoris"} aria-pressed={favorite} disabled={!valid}
            onClick={() => save({ favorites: favorite ? favorites.filter(c => c !== color) : [color, ...favorites] })}>
            <Star className={favorite ? "fill-current" : ""} />
          </IconButton>
        </div>
        {!valid && <p role="alert" className="text-destructive">Saisissez 3 ou 6 chiffres hexadécimaux.</p>}
        <Palettes color={valid} select={setInput} preferences={preferences} save={save} used={used} />
        {([["Favoris", favorites], ["Récentes", recent]] as const).map(([name, colors]) => (
          colors.length > 0 && <section key={name} className="space-y-2 border-t pt-2">
            <h4 className="font-semibold">{name}</h4>
            <Swatches color={valid} colors={colors} select={setInput} />
          </section>
        ))}
      </div>
      <div className="flex shrink-0 items-center gap-2 border-t p-2.5">
        <div className="flex h-7 flex-1 overflow-hidden rounded-md border" aria-hidden="true">
          <span className="flex-1" style={{ backgroundColor: value }} />
          <span className="flex-1" style={{ backgroundColor: color }} />
        </div>
        <Button type="button" className="rounded-md" disabled={!valid} onClick={apply}><Check /> Appliquer</Button>
      </div>
      {picking && page && <Eyedropper page={page} onClose={() => setPicking(false)} onPick={hex => {
        setInput(hex);
        setPicking(false);
      }} />}
    </>
  );
}
