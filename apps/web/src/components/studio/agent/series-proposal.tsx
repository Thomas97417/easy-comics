import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { seriesRows, seriesShift, type SeriesProposal } from "@my-better-t-app/backend/agent/story-series";
import { comicChapters } from "@/lib/comic/format";
import { watchDraftWrites } from "@/lib/comic/storage";
import { lastLocalChapter } from "@/lib/comic/story/series-drafts";
import type { StoryGroup } from "./use-story-review";

// Le compte ne connaît pas forcément les chapitres créés sur cet appareil.
// Figer les numéros affichés au clic et les vérifier de nouveau avant toute écriture.
export function useSeriesProposal(group: StoryGroup, ownerId?: string): { group: StoryGroup; issue?: string } {
  const { proposal } = group;
  const target = !group.outcome && proposal.scope === "collection" ? proposal.target : undefined;
  const id = target?.id;
  const published = target?.chapterCount;
  const series = useQuery(api.comicSeries.getMine, id && ownerId ? { seriesId: id } : "skip");
  const [local, setLocal] = useState<{ key: string; last: number | null }>();
  const key = JSON.stringify([ownerId, id, published]);
  useEffect(() => {
    if (!ownerId || !id || published === undefined) return;
    let version = 0;
    const refresh = async () => {
      const current = ++version;
      const last = await lastLocalChapter(ownerId, id, published).catch(() => null);
      if (current === version) setLocal({ key, last });
    };
    void refresh();
    const stop = watchDraftWrites(write => {
      if (write.seriesId === id) void refresh();
    });
    return () => { version++; stop(); };
  }, [key, ownerId, id, published]);
  if (!target || proposal.scope !== "collection") return { group };
  if (target.conflicts.length) return { group, issue:
    `Plusieurs fiches du même type portent le même nom (${target.conflicts.join(", ")}). Renomme les doublons puis demande une nouvelle proposition.` };
  if (local?.key !== key || series === undefined) return { group, issue: "Vérification de la série et des brouillons…" };
  if (local.last === null) return { group, issue: "Impossible de vérifier les chapitres sur cet appareil." };
  if (!series || series.title !== target.title || !!series.webtoon !== proposal.webtoon ||
      series.plotRevision !== target.revision || series.chapterCount !== published ||
      series.draftNumbers?.some(item => item.number > target.after))
    return { group, issue: "La série ou ses chapitres ont changé. Demande une nouvelle proposition." };
  const after = Math.max(target.after, local.last);
  const { members, title, webtoon } = proposal;
  if (members[members.length - 1].number + seriesShift(members, after) > 9999)
    return { group, issue: "Ce rattachement dépasserait le numéro de chapitre maximal." };
  if (after === target.after) return { group };
  const updated = { ...target, after };
  const rows = seriesRows(title, webtoon, members, updated);
  return { group: { ...group, proposal: { ...proposal, target: updated, rows } } };
}

export function SeriesNotice({ proposal }: { proposal: SeriesProposal }) {
  const { target, members, similar } = proposal;
  return (
    <div className="space-y-1">
      {target ? <>
        <p className="font-medium">La trame de « {target.title} » sera conservée.</p>
        {!!seriesShift(members, target.after) && (
          <p>Pour éviter les numéros déjà pris, la numérotation commencera au chapitre {target.after + 1}. Les titres des fichiers resteront inchangés.</p>
        )}
        {target.overLimit && <p>Après le rattachement, active au maximum huit fiches de personnages ou de styles par conversation.</p>}
      </> : <>
        {!!similar?.length && <p className="font-medium">Titres proches sur ton compte · {similar.join(" · ")}</p>}
        <p className="font-medium">Cette série privée sera créée sur ton compte avec {members.length === 1 ?
          "ce brouillon" : `ces ${members.length} brouillons`}.</p>
        <p className="text-muted-foreground">Elle reprendra la trame de série du chapitre {proposal.source}.</p>
      </>}
      <p className="text-muted-foreground">Les fiches seront partagées entre les chapitres. Les planches locales restent sur cet appareil. Rien ne sera publié.</p>
    </div>
  );
}

export function seriesButton(proposal: SeriesProposal) {
  if (!proposal.target) return "Créer et rattacher";
  return proposal.members.length === 1 ? "Rattacher le chapitre" : "Rattacher les " + comicChapters(proposal.members.length);
}
