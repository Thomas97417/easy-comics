import type { WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";
import { panels, sequences, sound, speech, words } from "./layout";

export function fairShare(sample: WebtoonSample) {
  const panel = panels(sample);
  const scene = sequences(sample, "#fff2cf");
  const berry = "#ae2735";
  const caption = (text: string, y: number) => words(text, [42, y, 996, 155], "lilita-one", 60, "#391e19");
  const time = (text: string, width: number) =>
    words(text, [54, 28, width, 105], "space-mono", 43, "#ffffff", "center", berry);

  return [
    scene("Le lendemain", 1710, 76,
      words("PAS UNE MIETTE   /   CHAPITRE 2", [50, 55, 980, 90], "space-mono", 42, berry),
      words("LA RÈGLE DU JEU", [30, 151, 1020, 245], "bangers", 163, berry),
      panel(1, "Deux paires d’oreilles guettent le dernier éclair à la fraise", [0, 455, 1080, 1080]),
      caption("Même table. Même chat.", 1545)),
    scene("La proposition", 1560, 80,
      caption("Cette fois, Biscotte a retenu la leçon.", 0),
      panel(2, "Biscotte lève la patte, l’air décidé", [104, 243, 904, 904]),
      speech("On partage ?\nToi, tu coupes…", [48, 1080, 727, 409], "top", 66, 66)),
    scene("À vue de nez", 1405, 116,
      panel(3, "Une patte noire pousse un minuscule morceau de l’éclair", [0, 221, 1080, 1022]),
      time("08 H 03", 262),
      sound("TCHAC !", [549, 108, 475, 220], 145, 10, "#ffd047"),
      words("…", [268, 1253, 544, 139], "lilita-one", 111, "#391e19")),
    scene("Les petites lignes", 1770, 193,
      speech("Voilà.\nMoitié-moitié.", [404, 15, 642, 345], "bottom", 66, 61),
      panel(4, "Le chat garde la grosse part sous sa patte. Biscotte sourit.", [0, 305, 1080, 1080]),
      speech("… et moi,\nje choisis.", [31, 1363, 645, 362], "top", 30, 69)),
    scene("Le choix de Biscotte", 1525, 265,
      speech("Attends.\nQUOI ?", [532, 0, 503, 318], "bottom", 72, 65),
      panel(5, "Biscotte file avec la grande part. Le chat reste bouche bée.", [0, 292, 1080, 1080]),
      sound("ZOUM !", [50, 1242, 522, 221], 168, -12, "#ffd047")),
    scene("Au millimètre", 1990, 0,
      time("LE LENDEMAIN", 394),
      speech("Tu coupes\nencore ?", [26, 206, 570, 312], "bottom", 32, 58),
      panel(6, "Le chat mesure le nouvel éclair avec une règle. Biscotte jubile.", [0, 478, 1080, 1080]),
      caption("Le chat a aussi retenu la règle.", 1620),
      words("FIN", [346, 1802, 388, 121], "bangers", 79, berry)),
  ];
}
