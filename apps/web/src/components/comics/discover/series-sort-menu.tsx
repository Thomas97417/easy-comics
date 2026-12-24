import { useNavigate } from "@tanstack/react-router";
import { ArrowDownWideNarrow, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { isSeriesSort, seriesSortLabels, type SeriesSort } from "@/lib/comic/series-sort";

export function SeriesSortMenu({ sort }: { sort: SeriesSort }) {
  const navigate = useNavigate({ from: "/decouvrir" });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Trier les séries, ${seriesSortLabels[sort]}`}
        render={<Button type="button" variant="outline" className="h-[2.875rem] min-w-0 gap-2 rounded-lg px-3 text-sm font-semibold max-sm:grow @max-[30rem]:gap-1 @max-[30rem]:px-2 @max-[30rem]:text-[13px]" />}
      >
        <ArrowDownWideNarrow aria-hidden="true" className="@min-[26rem]:@max-[32rem]:hidden" />
        <span className="truncate @max-[32rem]:hidden">{seriesSortLabels[sort]}</span>
        <span className="@max-[26rem]:hidden @min-[32rem]:hidden">Trier</span>
        <ChevronDown aria-hidden="true" className="ml-auto text-muted-foreground @max-[26rem]:hidden" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-48 rounded-lg border p-1">
        <DropdownMenuRadioGroup
          aria-label="Trier les séries" value={sort}
          onValueChange={(value) => {
            if (!isSeriesSort(value) || value === sort) return;
            void navigate({
              search: (previous) => ({ ...previous, tri: value === "recentes" ? undefined : value }),
              resetScroll: false,
            });
          }}
        >
          {Object.entries(seriesSortLabels).map(([value, label]) => (
            <DropdownMenuRadioItem
              key={value} value={value} closeOnClick
              className="min-h-10 cursor-pointer rounded-md px-3 pr-9 text-sm font-medium data-checked:text-primary data-highlighted:bg-muted"
            >
              {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
