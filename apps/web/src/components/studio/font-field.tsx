import { Check } from "lucide-react";
import { useEffect } from "react";
import { DropdownMenu, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { comicFonts, textFont, type ComicFont } from "@/lib/comic/fonts";
import { ChoiceTrigger } from "./inspector-fields";
import { StudioMenu } from "./studio-controls";

const groups = [
  { label: "Essentiels", fonts: ["display", "body", "caption"] },
  { label: "Dialogues BD", fonts: ["comic-neue", "comic-relief", "balsamiq-sans", "coming-soon", "neucha", "sniglet", "architects-daughter", "itim"] },
  { label: "Manga et webtoon", fonts: ["nunito", "m-plus-rounded-1c", "zen-kaku-gothic-new", "oswald", "permanent-marker"] },
  { label: "Comics et action", fonts: ["bangers", "anton", "luckiest-guy", "racing-sans-one", "faster-one"] },
  { label: "Manuscrites", fonts: ["patrick-hand", "kalam", "caveat", "dancing-script", "indie-flower", "shadows-into-light", "pacifico"] },
  { label: "Horreur et suspense", fonts: ["creepster", "nosifer", "metal-mania", "rubik-wet-paint", "special-elite"] },
  { label: "Fantasy et légendes", fonts: ["cinzel", "medievalsharp", "uncial-antiqua", "pirata-one", "almendra"] },
  { label: "Science-fiction", fonts: ["space-mono", "orbitron", "chakra-petch", "vt323", "audiowide"] },
  { label: "Jeunesse", fonts: ["lilita-one", "fredoka", "chewy", "bubblegum-sans"] },
  { label: "Narration", fonts: ["dm-serif-text", "lora", "playfair-display"] },
] satisfies { label: string; fonts: ComicFont[] }[];

// Keep every name available for keyboard navigation. Applying a font to a
// clipped label would still make the browser download its files.
function observePreviews(list: HTMLDivElement | null) {
  if (!list) return;
  const labels = list.querySelectorAll<HTMLElement>("[data-font-preview]");
  const reveal = (label: HTMLElement) => { label.style.font = label.dataset.fontPreview!; };
  if (typeof IntersectionObserver === "undefined") {
    const menu = list.parentElement!;
    const update = () => {
      const bounds = menu.getBoundingClientRect();
      for (const label of labels) {
        const { top, bottom } = label.getBoundingClientRect();
        if (bottom > bounds.top && top < bounds.bottom) reveal(label);
      }
    };
    update();
    menu.addEventListener("scroll", update);
    return () => menu.removeEventListener("scroll", update);
  }
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || entry.intersectionRatio === 0) continue;
      reveal(entry.target as HTMLElement);
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.01 });
  labels.forEach(label => observer.observe(label));
  return () => observer.disconnect();
}

type Props = {
  value: ComicFont;
  disabled?: boolean;
  onPreview?: (font: ComicFont | null) => void;
  onSelect: (font: ComicFont) => void;
};

export function FontField({ value, disabled, onPreview, onSelect }: Props) {
  useEffect(() => () => onPreview?.(null), [onPreview]);

  return (
    <DropdownMenu
      onOpenChange={open => { if (!open) onPreview?.(null); }}
      onItemHighlighted={(element, { reason }) => {
        const id = element?.dataset.value;
        if (reason !== "none" && id && Object.hasOwn(comicFonts, id)) onPreview?.(id as ComicFont);
      }}
    >
      <ChoiceTrigger label="Police" disabled={disabled}>
        <span style={{ font: textFont(value, 14) }}>{comicFonts[value]?.name ?? "Personnalisé"}</span>
      </ChoiceTrigger>
      <StudioMenu align="end" className="max-h-[min(22rem,var(--available-height))] w-[max(16rem,var(--anchor-width))] max-w-[calc(100vw-1rem)] overscroll-contain">
        <div ref={observePreviews} className="divide-y divide-border">
          {groups.map(({ label, fonts }) => (
            <DropdownMenuGroup key={label} className="py-1 first:pt-0 last:pb-0">
              <DropdownMenuLabel className="text-[11px] font-semibold">{label}</DropdownMenuLabel>
              {fonts.map(id => (
                <DropdownMenuItem
                  key={id}
                  data-value={id}
                  className="h-10"
                  onPointerEnter={event => { if (event.pointerType !== "touch") onPreview?.(id); }}
                  onPointerLeave={() => onPreview?.(null)}
                  onClick={() => { if (id !== value) onSelect(id); }}
                >
                  <span className="flex-1 truncate" data-font-preview={textFont(id, 16)}>{comicFonts[id].name}</span>
                  {id === value && <Check className="size-3.5 text-primary" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </div>
      </StudioMenu>
    </DropdownMenu>
  );
}
