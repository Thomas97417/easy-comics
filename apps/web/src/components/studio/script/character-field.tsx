import { Autocomplete } from "@base-ui/react/autocomplete";
import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { ChevronDown } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import { TextField } from "../inspector-fields";
import { CardThumbnail } from "./series-guide/visual-cards";
import { useStory } from "./story-studio";

type Props = Pick<ComponentProps<typeof TextField>, "label" | "value" | "placeholder" | "className" | "editable" | "onCommit" | "maxLength">;

// Le nom reste du texte libre, même après suppression ou désactivation d’une fiche.
export function CharacterField(props: Props) {
  const { references, series } = useStory();
  const preview = useDraftValue(references);
  const [draft, edit] = useState<string>();
  const [typing, setTyping] = useState(false);
  const { value, onCommit, label, placeholder, maxLength, className } = props;
  const cards = preview && series.seriesId === preview.series?.id ?
    preview.cards.filter(card => card.kind === "character") : [];
  // Éviter de remplacer le champ sous le curseur quand les fiches finissent de charger.
  if (typing || (!cards.length && draft === undefined) || props.editable === false) {
    return <TextField {...props} onPreview={text => setTyping(text !== null)} />;
  }
  const needle = normalizeSearchText(draft ?? "");
  const matches = cards.filter(card => normalizeSearchText(card.name).includes(needle));
  function commit(name = draft) {
    if (name !== undefined && name !== value) onCommit(name);
    edit(undefined);
  }
  return (
    <Autocomplete.Root items={cards} filteredItems={matches} itemToStringValue={card => card.name}
      openOnInputClick value={draft ?? value} onValueChange={(name, details) => {
        if (details.reason === "item-press") commit(name);
        else edit(name);
      }}>
      <div className="relative min-w-0">
        <Autocomplete.Input aria-label={label} placeholder={placeholder} maxLength={maxLength}
          render={<Input className={cn("rounded-md border-transparent bg-muted pr-7 font-medium", className)} />}
          onBlur={() => commit()} onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Enter" && !event.currentTarget.getAttribute("aria-activedescendant")) event.currentTarget.blur();
          }} />
        <ChevronDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
      </div>
      {preview && matches.length > 0 && <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={5} collisionPadding={10} align="start" className="z-50 data-anchor-hidden:hidden">
          <Autocomplete.Popup className="w-[max(var(--anchor-width),15rem)] max-w-[calc(100vw-1.25rem)] rounded-lg border bg-popover p-1 text-xs text-popover-foreground shadow-lg">
            <Autocomplete.List aria-label="Personnages de la série"
              className="studio-scroll-area max-h-[min(17rem,var(--available-height)-1rem)] overflow-y-auto overscroll-contain">
              {matches.map(card => (
                <Autocomplete.Item key={card._id} value={card}
                  className="flex cursor-pointer items-center gap-2 rounded-md p-1.5 hover:bg-muted data-highlighted:bg-accent">
                  <CardThumbnail card={card} draftKey={preview.draftKey} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{card.name}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{card.description}</span>
                  </span>
                </Autocomplete.Item>
              ))}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>}
    </Autocomplete.Root>
  );
}
