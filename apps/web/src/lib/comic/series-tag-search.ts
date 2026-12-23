import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { seriesTagGroups, type SeriesTag } from "@my-better-t-app/backend/series-tags";

const aliases: Partial<Record<SeriesTag, string>> = {
  Shōnen: "shounen", Shōjo: "shoujo", Yōkai: "youkai", Kaijū: "kaijuu", Yonkoma: "4-koma",
  "Boys’ love": "bl|yaoi", "Girls’ love": "gl|yuri",
  "Science-fiction": "sci-fi|scifi|sf", "Tranche de vie": "slice of life",
  "Vie scolaire": "school life", "Comédie romantique": "romcom|romantic comedy",
  "D’ennemis à amoureux": "enemies to lovers", "D’amis à amoureux": "friends to lovers",
  "Romance lente": "slow burn", "Héros surpuissant": "overpowered|op mc",
  "De faible à fort": "weak to strong", "Jeu de survie": "survival game",
  "Arts martiaux": "martial arts", "Voyage dans le temps": "time travel",
  "Réincarnation": "reincarnation|rebirth", "Super-pouvoirs": "superpowers",
  "Basket-ball": "basketball", "Volley-ball": "volleyball", "E-sport": "esport",
  Humour: "comédie|comedy", Drame: "drama", Horreur: "horror", Magie: "magic",
};

const index = new Map<SeriesTag, string>();
const exact = new Map<string, SeriesTag>();
for (const { tags } of seriesTagGroups) {
  for (const tag of tags) {
    const names = [tag, ...(aliases[tag]?.split("|") ?? [])].map(normalizeSearchText);
    index.set(tag, names.join(" "));
    for (const name of names) exact.set(name, tag);
  }
}

export function searchSeriesTags(query: string) {
  const search = normalizeSearchText(query);
  if (!search) return query.trim() ? [] : seriesTagGroups;
  const terms = search.split(" ");
  return seriesTagGroups.map(({ label, tags }) => ({
    label,
    tags: tags.filter(tag => terms.every(term => index.get(tag)!.includes(term))),
  })).filter(group => group.tags.length);
}

export function suggestSeriesTags(query: string, counts: ReadonlyMap<SeriesTag, number>) {
  const search = normalizeSearchText(query);
  return searchSeriesTags(query).flatMap(group => group.tags)
    .map(tag => {
      const label = normalizeSearchText(tag);
      const rank = label === search ? 0 : label.startsWith(search) ? 1 : 2;
      return { tag, count: counts.get(tag) ?? 0, rank };
    })
    .filter(({ count }) => count > 0)
    .sort((a, b) => a.rank - b.rank || b.count - a.count || a.tag.localeCompare(b.tag, "fr"))
    .slice(0, 5);
}

export function exactSeriesTag(value: string) {
  return exact.get(normalizeSearchText(value));
}
