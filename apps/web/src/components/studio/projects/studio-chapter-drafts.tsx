import { Check, Cloud, HardDrive } from "lucide-react";
import { useContext, useEffect, useState } from "react";
import {
  DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { useRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { comicPages, comicSequences, comicTime, formatComicDate } from "@/lib/comic/format";
import { studioDrafts } from "@/lib/comic/route-lists";
import { listLocalDrafts, type DraftSummary } from "@/lib/comic/storage";
import { ProjectTabContext } from "./project-tab";

type Props = {
  series: OwnedSeries;
  current?: DraftSummary;
};

export function StudioChapterDrafts({ series, current }: Props) {
  const tab = useContext(ProjectTabContext);
  const ownerId = tab?.ownerId;
  const seriesId = series._id;
  const { results, status, loadMore } = useRouteList(studioDrafts, { seriesId });
  const [local, setLocal] = useState<DraftSummary[] | null>();
  useEffect(() => {
    let active = true;
    void listLocalDrafts({ seriesId, ownerId }).then(
      (drafts) => { if (active) setLocal(drafts); },
      () => { if (active) setLocal(null); },
    );
    return () => { active = false; };
  }, [seriesId, ownerId]);

  // Seul le compte confirme qu’un projet enregistré n’a pas déjà été publié ou programmé.
  const copies = new Map(local?.filter((item) => item.projectId).map((item) => [item.projectId, item]));
  const saved = new Set(results.map((item) => item.draftKey));
  const combined: DraftSummary[] = [
    ...results.map((item) => copies.get(item.projectId) ?? item),
    ...(local ?? []).filter((item) => !item.projectId && (!item.draftKey || !saved.has(item.draftKey))),
  ];
  const drafts = combined.filter((item) => !current ||
    (item.draftKey !== current.draftKey && (!current.projectId || item.projectId !== current.projectId)));
  drafts.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  // Garder le brouillon en cours visible dès sa création, avant sa première sauvegarde.
  if (current) drafts.unshift(current);

  if (!drafts.length && local && status === "Exhausted") return null;
  return (
    <DropdownMenuGroup>
      <DropdownMenuSeparator className="my-1" />
      <DropdownMenuLabel>Brouillons</DropdownMenuLabel>
      {drafts.map((item) => {
        const selected = item === current;
        const Icon = item.projectId ? Cloud : HardDrive;
        return (
          <DropdownMenuItem
            key={item.projectId ?? item.draftId ?? item.draftKey ?? "current"}
            aria-current={selected || undefined}
            className="gap-2.5 aria-current:bg-muted aria-current:font-semibold"
            onClick={() => {
              if (selected) return;
              tab?.openProject(item.projectId ? { projet: item.projectId } :
                { brouillon: item.draftId, serie: seriesId, webtoon: series.webtoon });
            }}
          >
            <Icon className="size-3.5 text-muted-foreground" aria-label={item.projectId ? "Sur le compte" : "Sur cet appareil"} />
            <span className="min-w-0 flex-1">
              <span className="block truncate" title={item.title}>{item.title}</span>
              <span className="block truncate text-[11px] font-normal text-muted-foreground">
                {series.webtoon ? comicSequences(item.pageCount) : comicPages(item.pageCount)}
                {item.updatedAt && ` · ${formatComicDate(item.updatedAt, true)} à ${comicTime.format(item.updatedAt)}`}
              </span>
            </span>
            {selected && <Check className="size-4 text-primary" aria-label="Chapitre actif" />}
          </DropdownMenuItem>
        );
      })}
      {(local === undefined || status === "LoadingFirstPage") && (
        <p role="status" className="p-2 text-xs text-muted-foreground">Chargement des brouillons…</p>
      )}
      {local === null && <p role="alert" className="p-2 text-xs text-muted-foreground">Brouillons locaux indisponibles.</p>}
      {(status === "CanLoadMore" || status === "LoadingMore") && (
        <DropdownMenuItem closeOnClick={false} disabled={status === "LoadingMore"} onClick={loadMore}>
          {status === "LoadingMore" ? "Chargement…" : "Afficher plus de brouillons"}
        </DropdownMenuItem>
      )}
    </DropdownMenuGroup>
  );
}
