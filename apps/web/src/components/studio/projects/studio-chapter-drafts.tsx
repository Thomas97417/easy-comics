import { Check, Cloud, HardDrive } from "lucide-react";
import {
  DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { comicPages, comicSequences, comicTime, formatComicDate, shortChapterTitle } from "@/lib/comic/format";
import type { DraftSummary } from "@/lib/comic/storage";
import { draftSearch } from "@/lib/comic/project-groups";
import type { StudioSearch } from "./project-tab";
import type { StudioChapterLists } from "./use-studio-chapter-lists";

type Props = {
  series: OwnedSeries;
  current?: DraftSummary;
  lists: StudioChapterLists;
  onChoose: (target: StudioSearch) => void;
  onCurrent?: () => void;
};

export function StudioChapterDrafts({ series, current, lists, onChoose, onCurrent }: Props) {
  const { combined, local, drafts: { status, loadMore } } = lists;
  const drafts = combined.filter((item) => !current ||
    (item.draftKey !== current.draftKey && (!current.projectId || item.projectId !== current.projectId)));
  // Garder le brouillon en cours visible dès sa création, avant sa première sauvegarde.
  if (current) drafts.unshift(current);
  const numberOf = (item: DraftSummary) => lists.numbers?.get(item.draftKey ?? "");
  if (lists.numbers?.size) drafts.sort((a, b) => (numberOf(a) ?? Infinity) - (numberOf(b) ?? Infinity));

  if (!drafts.length && local !== null) return null;
  return (
    <DropdownMenuGroup>
      <DropdownMenuSeparator className="my-1" />
      <DropdownMenuLabel>Brouillons</DropdownMenuLabel>
      {drafts.map((item) => {
        const selected = item === current;
        const number = numberOf(item);
        const name = number && shortChapterTitle(item.title, series.title, number);
        const Icon = item.projectId ? Cloud : HardDrive;
        return (
          <DropdownMenuItem
            key={item.projectId ?? item.draftId ?? item.draftKey ?? "current"}
            aria-current={selected || undefined}
            className="gap-2.5 aria-current:bg-muted aria-current:font-semibold"
            onClick={() => selected ? onCurrent?.() : onChoose(draftSearch(item, series))}
          >
            <Icon className="size-3.5 text-muted-foreground" aria-label={item.projectId ? "Sur le compte" : "Sur cet appareil"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate" title={item.title}>
                {number ? `Ch. ${number}` + (name ? " · " + name : "") : item.title}
              </span>
              <span className="block truncate text-[11px] font-normal text-muted-foreground">
                {series.webtoon ? comicSequences(item.pageCount) : comicPages(item.pageCount)}
                {item.updatedAt && ` · ${formatComicDate(item.updatedAt, true)} à ${comicTime.format(item.updatedAt)}`}
              </span>
            </span>
            {selected && <Check className="size-4 text-primary" aria-label="Chapitre actif" />}
          </DropdownMenuItem>
        );
      })}
      {local === null && <p role="alert" className="p-2 text-xs text-muted-foreground">Brouillons locaux indisponibles.</p>}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <DropdownMenuItem closeOnClick={false} disabled={status === "LoadingMore"} onClick={loadMore}>
          {status === "LoadingMore" ? "Chargement…" : "Afficher plus de brouillons"}
        </DropdownMenuItem>
      )}
    </DropdownMenuGroup>
  );
}
