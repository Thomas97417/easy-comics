import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

type Creator = FunctionReturnType<typeof api.comicCreators.ranking>["page"][number];
export type CreatorPeriod = "week" | "all";
export type RankedCreator = Creator & { rank: number; tied: boolean };
export type FeaturedCreator = RankedCreator & { title: string; cover: string | null; period: CreatorPeriod };

// Calculer les rangs avant de sélectionner les trois profils, y compris les ex æquo en limite de page.
export function rankCreators(creators: Creator[]): RankedCreator[] {
  let rank = 0;
  return creators.map((creator, index) => {
    if (creator.viewCount !== creators[index - 1]?.viewCount) rank = index + 1;
    const tied = rank !== index + 1 || creator.viewCount === creators[index + 1]?.viewCount;
    return { ...creator, rank, tied };
  });
}
