import { useRouteList } from "@/hooks/use-route-list";
import { rankCreators, type CreatorPeriod, type FeaturedCreator } from "@/lib/comic/creator-ranking";
import { creatorRanking } from "@/lib/comic/route-lists";

export function useCreatorRanking(period?: CreatorPeriod) {
  const weekly = useRouteList(creatorRanking, period ? { period: "week" } : "skip");
  const emptyWeek = weekly.status === "Exhausted" && !weekly.results.length;
  const global = useRouteList(creatorRanking, period === "all" || emptyWeek ? { period: "all" } : "skip");
  const ranking = period === "all" ? global : weekly;
  // Le filtre de période ne change que le classement. Sans vues récentes, montrer les plus lus au total.
  const highlights = emptyWeek ? global : weekly;
  const results = rankCreators(ranking.results);
  const leaders = highlights === ranking ? results : rankCreators(highlights.results.slice(0, 4));
  const featured: FeaturedCreator[] = leaders.slice(0, 3).map((creator) => ({
    ...creator, title: creator.name, cover: creator.series.find(({ cover }) => cover)?.cover ?? null,
    period: emptyWeek ? "all" : "week",
  }));
  return { ...ranking, results, featured, loadingFeatured: highlights.status === "LoadingFirstPage" };
}
