import { Check, Star } from "lucide-react";
import { comicFonts, textFont, type ComicFont } from "@/lib/comic/fonts";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";

// Keep every name available for keyboard navigation. Applying a font to a
// clipped label would still make the browser download its files.
function observePreviews(list: HTMLDivElement | null) {
  if (!list) return;
  const labels = list.querySelectorAll<HTMLElement>("[data-font-preview]");
  const reveal = (label: HTMLElement) => { label.style.font = label.dataset.fontPreview!; };
  if (typeof IntersectionObserver === "undefined") {
    const menu = list;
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
  groups: { label: string; fonts: ComicFont[] }[];
  favorites: ComicFont[];
  value: ComicFont;
  select: (id: ComicFont) => void;
  toggle: (id: ComicFont) => void;
  preview?: (id: ComicFont | null) => void;
};

export function FontList({ groups, value, favorites, select, toggle, preview }: Props) {
  return (
    <div ref={observePreviews} className="studio-scroll-area min-h-0 divide-y divide-border overflow-y-auto overscroll-contain px-1.5 pb-1.5">
      {groups.map(({ label, fonts }) => (
        <div key={label} role="group" aria-label={label || "Polices"} className="py-1 last:pb-0">
          {label && <h4 className="px-2 py-2 text-[11px] font-semibold text-muted-foreground">{label}</h4>}
          {fonts.map(id => {
            const name = comicFonts[id].name;
            const favorite = favorites.includes(id);
            return (
              <div key={id} className={cn("flex items-center rounded-md pr-1 hover:bg-muted focus-within:bg-muted",
                id === value && "bg-accent text-accent-foreground")}>
                <button
                  type="button" aria-pressed={id === value} data-value={id}
                  className="flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md px-2 text-left outline-ring"
                  onPointerEnter={event => { if (event.pointerType !== "touch") preview?.(id); }}
                  onPointerLeave={() => preview?.(null)}
                  onFocus={() => preview?.(id)}
                  onBlur={() => preview?.(null)}
                  onClick={() => select(id)}
                >
                  <span className="flex-1 truncate" data-font-preview={textFont(id, 16)}>{name}</span>
                  {id === value && <Check className="size-3.5 text-primary" />}
                </button>
                <IconButton
                  label={favorite ? `Retirer ${name} des favoris` : `Ajouter ${name} aux favoris`}
                  aria-pressed={favorite} onClick={() => toggle(id)}
                >
                  <Star className={favorite ? "fill-current" : undefined} />
                </IconButton>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
