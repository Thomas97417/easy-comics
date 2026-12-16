const pastryTags = ["Humour", "Jeunesse", "Tranche de vie"] as const;

export const webtoonSamples = [
  {
    slug: "la-septieme-vague",
    title: "La septième vague",
    tags: ["Fantastique", "Drame", "Aventure"],
    art: "/comic/wt-maree.webp",
    blurb: "Pour sa première nuit seule au phare, Alma emporte le sifflet de sa mère.",
  },
  {
    slug: "pas-une-miette",
    title: "Pas une miette",
    tags: pastryTags,
    art: "/comic/wt-miette.webp",
    blurb: "Un croissant, un tabouret et quatre pattes beaucoup trop courtes. Biscotte a un plan.",
  },
  {
    slug: "pas-une-miette-2",
    seriesSlug: "pas-une-miette",
    chapter: 2,
    title: "La règle du jeu",
    tags: pastryTags,
    art: "/comic/wt-miette-2.webp",
    blurb: "Après le vol du croissant, Biscotte propose une nouvelle règle pour partager le dernier éclair. Le chat aurait dû écouter jusqu’au bout.",
  },
  {
    slug: "a-vol-de-papier",
    title: "À vol de papier",
    tags: ["Romance", "Tranche de vie"],
    art: "/comic/wt-orage.webp",
    blurb: "D’un balcon à l’autre, Lou et son voisin s’échangent des signes. Ce soir, l’un d’eux prend son envol.",
  },
] as const;

export type WebtoonSample = typeof webtoonSamples[number];

export function sampleBySlug(slug: unknown) {
  return webtoonSamples.find((sample) => sample.slug === slug);
}
