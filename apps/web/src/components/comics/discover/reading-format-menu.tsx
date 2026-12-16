import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, LibraryBig, PanelsTopLeft, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { FormatFilter } from "@/lib/comic/series-sort";
import { cn } from "@/lib/utils";

const formats = [
  { value: "all", label: "Tous les formats", icon: LibraryBig, detail: null },
  { value: "planches", label: "Planches", icon: PanelsTopLeft, detail: "Page par page" },
  { value: "webtoon", label: "Webtoons", icon: Smartphone, detail: "Défilement vertical" },
] as const;

export function ReadingFormatMenu({ format, series }: { format?: FormatFilter; series: boolean }) {
  const navigate = useNavigate({ from: "/decouvrir" });
  const selected = formats.find(({ value }) => value === format) ?? formats[0];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Format de lecture, ${selected.label}`}
        render={<Button type="button" variant="outline" className={cn(
          "h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold max-sm:grow",
          series && "@max-[30rem]:gap-1 @max-[30rem]:px-2 @max-[30rem]:text-[13px] @max-[21rem]:px-1.5",
          format && "border-brand/40 bg-accent text-accent-foreground dark:border-brand/50",
        )} />}
      >
        <selected.icon aria-hidden="true" className={series ? "@max-[36rem]:hidden" : undefined} />
        {series && !format ? (
          <>
            <span className="@max-[36rem]:hidden">{selected.label}</span>
            <span className="@min-[36rem]:hidden">Formats</span>
          </>
        ) : selected.label}
        <ChevronDown aria-hidden="true" className="ml-auto opacity-65" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-60 rounded-xl border p-1.5">
        <DropdownMenuRadioGroup
          aria-label="Format de lecture" value={selected.value}
          onValueChange={(value) => {
            if (value === selected.value) return;
            void navigate({
              search: (previous) => ({ ...previous, format: value === "all" ? undefined : value }),
              resetScroll: false,
            });
          }}
        >
          {formats.map(({ value, label, icon: Icon, detail }) => (
            <DropdownMenuRadioItem
              key={value} value={value} closeOnClick
              className="min-h-11 cursor-pointer gap-3 rounded-lg px-3 pr-9 text-sm font-semibold data-highlighted:bg-muted data-checked:bg-accent data-checked:text-accent-foreground"
            >
              <Icon aria-hidden="true" className="size-[18px]" />
              <span>
                {label}
                {detail && <span className="block text-xs font-normal text-muted-foreground">{detail}</span>}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
