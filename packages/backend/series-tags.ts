export const maxSeriesNotes = 2400;
export const seriesStatuses = ["En cours", "En pause", "Terminée"] as const;
export type SeriesStatus = typeof seriesStatuses[number];
export type SeriesCriteria = { releaseStatus?: SeriesStatus; minChapters?: number; maxChapters?: number; minPages?: number; maxPages?: number };

export function validChapterRange({ minChapters, maxChapters }: SeriesCriteria) {
  return validRange(minChapters, maxChapters);
}

export function validRange(min?: number, max?: number) {
  return [min, max].every(value => value === undefined || (Number.isSafeInteger(value) && value >= 1))
    && (min === undefined || max === undefined || min <= max);
}

export function hasSeriesCriteria({ releaseStatus, minChapters, maxChapters, minPages, maxPages }: SeriesCriteria) {
  return !!releaseStatus || minChapters !== undefined || maxChapters !== undefined || minPages !== undefined || maxPages !== undefined;
}

export function matchesSeriesCriteria(
  status: SeriesStatus | undefined, chapters: number, { releaseStatus, minChapters, maxChapters, minPages, maxPages }: SeriesCriteria, pages?: number,
) {
  return (!releaseStatus || (status ?? "En cours") === releaseStatus) &&
    (minChapters === undefined || chapters >= minChapters) && (maxChapters === undefined || chapters <= maxChapters)
    && (minPages === undefined || (pages !== undefined && pages >= minPages))
    && (maxPages === undefined || (pages !== undefined && pages <= maxPages));
}

// Les libellés des tags sont aussi utilisés en base et dans les liens de Découvrir.
export const seriesTagGroups = [
  { label: "Genres", tags: [
    "Action", "Aventure", "Drame", "Enquête", "Fantastique", "Fantasy", "Historique", "Horreur",
    "Humour", "Mystère", "Policier", "Psychologique", "Romance", "Science-fiction", "Sport",
    "Super-héros", "Surnaturel", "Thriller", "Tranche de vie",
  ] },
  { label: "Manga et publics", tags: [
    "Manga", "Manhwa", "Manhua", "Global manga", "Kodomo", "Shōnen", "Shōjo", "Seinen", "Josei",
    "Jeunesse", "Young adult", "Gekiga", "Yonkoma", "One-shot", "Anthologie",
  ] },
  { label: "Fantasy et magie", tags: [
    "Isekai", "Isekai inversé", "Dark fantasy", "High fantasy", "Fantasy urbaine", "Heroic fantasy",
    "Magie", "Magical girl", "Alchimie", "Sorcellerie", "Nécromancie", "Invocation", "Malédiction",
    "Mythologie", "Folklore", "Contes et légendes", "Royaumes", "École de magie",
  ] },
  { label: "Science et futur", tags: [
    "Anticipation", "Cyberpunk", "Steampunk", "Space opera", "Mecha", "Dystopie", "Post-apocalyptique",
    "Voyage dans le temps", "Boucle temporelle", "Mondes parallèles", "Réalité virtuelle", "Intelligence artificielle",
    "Robots", "Cyborgs", "Extraterrestres", "Exploration spatiale", "Expériences scientifiques",
  ] },
  { label: "Combat et progression", tags: [
    "Arts martiaux", "Wuxia", "Xianxia", "Murim", "Cultivation", "Escrime", "Combats de rue", "Tournoi",
    "Entraînement", "Super-pouvoirs", "Guilde", "Donjons", "Chasseurs", "RPG", "MMORPG", "Système de niveaux",
    "Quêtes", "Jeu de survie", "Battle royale", "Stratégie", "Survie",
  ] },
  { label: "Personnages et destins", tags: [
    "Protagoniste féminin", "Protagoniste masculin", "Duo", "Récit choral", "Anti-héros", "Antagoniste",
    "Héros surpuissant", "De faible à fort", "Identité secrète", "Double vie", "Élu", "Réincarnation",
    "Régression", "Transmigration", "Seconde chance", "Échange de corps", "Métamorphose", "Amnésie",
    "Rédemption", "Vengeance", "Quête initiatique",
  ] },
  { label: "Amour et relations", tags: [
    "Comédie romantique", "Romance historique", "Premier amour", "Amour interdit", "Amour à sens unique",
    "Triangle amoureux", "Amis d’enfance", "D’amis à amoureux", "D’ennemis à amoureux", "Romance lente",
    "Faux couple", "Mariage arrangé", "Harem", "Harem inversé", "Otome", "Boys’ love", "Girls’ love",
    "LGBTQ+", "Amitié", "Rivalité", "Famille", "Famille choisie", "Fratrie", "Parentalité",
  ] },
  { label: "Époques et lieux", tags: [
    "Préhistoire", "Antiquité", "Moyen Âge", "Japon féodal", "Époque victorienne", "Seconde Guerre mondiale",
    "Époque contemporaine", "Uchronie", "Western", "Pirates", "Samouraïs", "Ninjas", "Chevaliers", "Vikings",
    "Noblesse", "Palais impérial", "Campagne", "Ville", "Île déserte", "Monde sous-marin",
  ] },
  { label: "Créatures et esprits", tags: [
    "Animaux", "Anthropomorphisme", "Anges", "Démons", "Dieux", "Dragons", "Elfes", "Fées", "Fantômes",
    "Loups-garous", "Monstres", "Kaijū", "Sirènes", "Vampires", "Yōkai", "Zombies", "Exorcisme", "Possession",
  ] },
  { label: "Société et quotidien", tags: [
    "Vie scolaire", "Lycée", "Université", "Vie de bureau", "Colocation", "Cuisine", "Gastronomie", "Voyage",
    "Nature", "Écologie", "Médecine", "Justice", "Politique", "Guerre", "Militaire", "Religion", "Philosophie",
    "Santé mentale", "Harcèlement", "Deuil", "Passage à l’âge adulte", "Autobiographie",
  ] },
  { label: "Crime et suspense", tags: [
    "Détective", "Espionnage", "Mafia", "Yakuza", "Gangs", "Délinquance", "Assassins", "Tueurs en série",
    "Braquage", "Prison", "Complot", "Disparition", "Jeux de hasard", "Manipulation", "Énigmes", "Huis clos",
    "Horreur psychologique", "Horreur cosmique", "Gore",
  ] },
  { label: "Arts et sports", tags: [
    "Musique", "Idols", "Danse", "Théâtre", "Cinéma", "Dessin", "Littérature", "Mode", "Photographie",
    "Jeux vidéo", "E-sport", "Jeux de société", "Football", "Basket-ball", "Volley-ball", "Baseball", "Tennis",
    "Boxe", "Cyclisme", "Natation", "Course automobile",
  ] },
  { label: "Ambiances", tags: [
    "Absurde", "Burlesque", "Gag", "Humour noir", "Parodie", "Satire", "Décalé", "Feel good", "Iyashikei",
    "Poétique", "Onirique", "Contemplatif", "Mélancolique", "Sombre", "Tragédie", "Expérimental",
  ] },
] as const;

export type SeriesTag = typeof seriesTagGroups[number]["tags"][number];
export const seriesTags = seriesTagGroups.flatMap<SeriesTag>(({ tags }) => tags);
const knownTags = new Set<string>(seriesTags);

export function isSeriesTag(value: unknown): value is SeriesTag {
  return typeof value === "string" && knownTags.has(value);
}

export const invalidSeriesTags = "Choisissez des tags de la liste sans doublon.";

export function validSeriesTags(tags: unknown[]): tags is SeriesTag[] {
  return tags.every(isSeriesTag) && new Set(tags).size === tags.length;
}

// Les premières séries importées ne contiennent qu’un genre.
export function tagsForSeries({ tags, genre }: { tags?: SeriesTag[]; genre?: string }) {
  return tags ?? (isSeriesTag(genre) ? [genre] : []);
}

type TaggedSeries = {
  tags: SeriesTag[]; webtoon?: boolean; chapterCount: number; publicPageCount?: number;
  releaseInfo?: { status: SeriesStatus }; releaseStatus?: SeriesStatus;
};
type Filters = SeriesCriteria & { webtoon?: boolean; tags?: string[]; excludedTags?: string[] };

// Les cartes et les combinaisons de tags suivent les mêmes règles, y compris pour les planches.
export function filterSeries<T extends TaggedSeries>(series: T[], filters: Filters) {
  const { webtoon, tags, excludedTags } = filters;
  if (webtoon === undefined && !tags && !excludedTags && !hasSeriesCriteria(filters)) return series;
  return series.filter(card =>
    (webtoon === undefined || !!card.webtoon === webtoon) &&
    matchesSeriesCriteria(card.releaseStatus ?? card.releaseInfo?.status, card.chapterCount, filters, card.publicPageCount) &&
    (!tags || tags.every(tag => card.tags.some(assigned => assigned === tag))) &&
    !card.tags.some(tag => excludedTags?.includes(tag)));
}

export function countSeriesTags(rows: (TaggedSeries & { count?: number })[], filters: Filters = {}) {
  const counts = new Map<SeriesTag, number>();
  for (const { tags, count = 1 } of filterSeries(rows, filters)) {
    for (const tag of new Set(tags)) counts.set(tag, (counts.get(tag) ?? 0) + count);
  }
  return counts;
}
