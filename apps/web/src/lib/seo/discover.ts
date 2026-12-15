const chapters = {
  path: "/decouvrir",
  title: "Derniers chapitres de BD, mangas et comics — Trame",
  description: "Lisez les derniers chapitres de bandes dessinées, mangas et comics publiés par la communauté Trame. Commencez votre lecture sans compte.",
};

const series = {
  path: "/decouvrir?vue=series",
  title: "Séries de BD, mangas et comics à lire en ligne — Trame",
  description: "Parcourez les séries de la communauté Trame, choisissez votre prochaine BD et retrouvez tous ses chapitres dans l’ordre de lecture.",
};

const creators = {
  path: "/decouvrir?vue=createurs",
  title: "Créateurs de BD les plus lus cette semaine — Trame",
  description: "Découvrez les créateurs dont les BD ont été les plus lues ces sept derniers jours sur Trame et explorez leurs séries.",
};

const allTime = {
  path: "/decouvrir?vue=createurs&periode=global",
  title: "Classement général des créateurs de BD — Trame",
  description: "Retrouvez les créateurs de BD, mangas et comics les plus lus sur Trame depuis le début du classement et découvrez leurs œuvres.",
};

export const discoverPages = [chapters, series, creators, allTime];

export function discoverMetadata(search: { vue?: "series" | "createurs"; periode?: "global" }) {
  if (search.vue === "createurs") return search.periode === "global" ? allTime : creators;
  return search.vue === "series" ? series : chapters;
}
