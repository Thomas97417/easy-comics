import type { Comic } from "../model";
import type { WebtoonSample } from "@my-better-t-app/backend/collection/webtoons";
import { fairShare } from "./fair-share";
import { panels, sequences, sound, speech, words } from "./layout";

function tide(sample: WebtoonSample) {
  const panel = panels(sample);
  const scene = sequences(sample, "#061927");
  const warm = "#ffcc7b";
  const cool = "#9ce5ee";
  const voice = (line: string, y: number) => words(line, [52, y, 976, 168], "dm-serif-text", 55, "#ffefd9");
  return [
    scene("Le quart de minuit", 1650, 170,
      panel(1, "Le phare dans la tempête", [0, 0, 1080, 1070]),
      words("ÎLE D’OUESSANT   /   23 H 59", [65, 87, 643, 92], "caption", 36, "#061927", "center", warm),
      words("LA SEPTIÈME VAGUE", [30, 1120, 1020, 210], "display", 133, warm),
      voice("Quand j’étais petite, maman me laissait\nprendre le quart de minuit.", 1410)),
    scene("Le sifflet", 1490, 104,
      panel(2, "Alma et le sifflet en laiton", [180, 0, 900, 1020], [0.55, 0.5]),
      voice("Elle comptait les vagues.\nÀ la septième, je soufflais.", 1095),
      words("Fiiiiii…", [90, 1300, 470, 160], "kalam", 103, cool)),
    scene("L’interrupteur", 970, 220,
      words("Puis elle éteignait le phare.", [60, 0, 960, 120], "dm-serif-text", 55, "#ffefd9"),
      panel(3, "La main sur le levier", [0, 220, 942, 645], [0.5, 0.48]),
      sound("CLAC", [562, 682, 428, 219], 165, -12, warm)),
    scene("Compter seule", 2010, 300,
      voice("Ce soir, pour la première fois,\nje dois compter toute seule.", 35),
      panel(4, "Des cercles bleus à la surface", [0, 372, 1080, 1080]),
      words("Cinq.", [92, 1520, 330, 125], "dm-serif-text", 66, cool),
      words("Six…", [600, 1810, 330, 125], "dm-serif-text", 66, cool)),
    scene("La septième", 1790, 210,
      words("Sept.", [90, 10, 900, 174], "dm-serif-text", 100, "#ffffff"),
      panel(5, "Une baleine lumineuse s’élève au-dessus du phare", [0, 500, 1080, 1240], [0.43, 0.5])),
    scene("La berceuse", 2080, 0,
      panel(6, "Alma effleure la joue de la baleine", [0, 234, 1080, 1080]),
      speech("Tu te souviens\nde moi ?", [34, 0, 545, 323], "bottom", 27),
      voice("Elle m’a répondu en chantant.", 1370),
      words("La berceuse de maman.", [40, 1615, 1000, 180], "dm-serif-text", 74, warm),
      words("✦", [400, 1860, 280, 110], "body", 54, cool)),
  ];
}

function heist(sample: WebtoonSample) {
  const ink = "#391e19";
  const red = "#b32b1b";
  const panel = panels(sample);
  const scene = sequences(sample, "#fff2cf");
  const time = (text: string, y: number) => words(text, [54, y, 255, 104], "space-mono", 46, "#ffffff", "center", red);
  const voice = (text: string, y: number) => words(text, [44, y, 992, 161], "lilita-one", 62, ink);
  return [
    scene("La cible", 1512, 68,
      words("PAS UNE MIETTE", [28, 35, 1024, 248], "bangers", 178, red),
      panel(1, "Le dernier croissant", [0, 320, 1080, 936]),
      time("08 H 03", 360),
      voice("Le dernier croissant de la fournée.", 1300)),
    scene("Le cerveau", 1270, 100,
      panel(2, "Biscotte a des croissants dans les yeux", [123, 80, 890, 866]),
      time("08 H 04", 5),
      speech("J’ai un plan !", [418, 832, 607, 263], "top", 24, 66),
      voice("Un seul obstacle.", 1102)),
    scene("Le casse", 1320, 75,
      words("MES PATTES.", [34, 0, 1012, 190], "bangers", 147, red),
      panel(3, "Biscotte pousse le tabouret", [0, 218, 1080, 1080]),
      sound("HHNNNG !", [53, 310, 588, 208], 142, -11, "#ffde64")),
    scene("À portée de truffe", 1350, 55,
      voice("À une moustache du but…", 0),
      panel(4, "Une patte noire surgit", [38, 213, 1004, 1004]),
      sound("FIOU !", [500, 847, 478, 210], 167, -15, "#fffaf2")),
    scene("Le partage", 1520, 232,
      panel(5, "Une miette sur l’assiette", [155, 0, 770, 789]),
      words("…", [250, 796, 580, 150], "lilita-one", 116, ink),
      speech("Hé ! On avait dit\nmoitié-moitié !", [64, 1060, 738, 400], "top", 73, 72)),
    scene("La part du chat", 1710, 0,
      panel(6, "Le chat déguste son butin", [0, 252, 1080, 1080]),
      speech("C’est ça.", [498, 12, 513, 333], "bottom", 61, 71),
      speech("Toi, le travail.\nMoi, la dégustation.", [189, 1135, 829, 403], "top", 85, 67),
      words("FIN", [370, 1547, 340, 115], "bangers", 78, red)),
  ];
}

function rain(sample: WebtoonSample) {
  const panel = panels(sample);
  const scene = sequences(sample, "#fff5f1");
  const plum = "#482946";
  const rose = "#ac2648";
  const voice = (text: string, y: number) => words(text, [60, y, 960, 196], "patrick-hand", 68, plum);
  return [
    scene("Les voisins", 1690, 125,
      panel(1, "Un oiseau de papier traverse la ruelle", [0, 0, 1080, 1070]),
      words("À vol de papier", [28, 1135, 1024, 210], "dm-serif-text", 133, rose),
      voice("Quarante-deux jours qu’on se disait\nbonjour de la main.", 1420)),
    scene("Le premier pas", 1410, 80,
      panel(2, "Lou rattrape une grue rouge", [143, 0, 937, 1024], [0.62, 0.5]),
      voice("Et le jour où il s’est enfin décidé\nà m’écrire…", 1120)),
    scene("L’invitation", 1230, 145,
      words("… il n’a pas écrit un mot.", [30, 0, 1020, 175], "dm-serif-text", 68, rose),
      panel(3, "Deux silhouettes dessinées sous un parapluie", [76, 284, 928, 928])),
    scene("En face", 1180, 130,
      panel(4, "Le voisin rougit à sa fenêtre", [0, 0, 869, 938], [0.55, 0.5]),
      speech("Alors… ?", [516, 805, 508, 305], "top", 19, 62)),
    scene("La réponse", 1450, 294,
      voice("J’ai plié ma réponse en quatre.", 0),
      panel(5, "Lou lance son avion de papier", [0, 240, 1080, 960], [0.5, 0.24]),
      words("Une minute plus tard, en bas…", [63, 1288, 954, 126], "kalam", 57, rose)),
    scene("Sous le même parapluie", 2590, 0,
      speech("Il manque un truc\nsur ton dessin.", [275, 0, 752, 341], "bottom", 82, 61),
      speech("Quoi ?", [31, 336, 396, 222], "bottom", 64),
      panel(6, "Ils se rejoignent sous le même parapluie", [0, 515, 1080, 1080]),
      speech("Nos prénoms.\nMoi, c’est Lou.", [363, 1440, 675, 345], "top", 74, 59),
      speech("Noé.", [70, 1658, 326, 239], "top", 58),
      voice("Il a plu encore vingt minutes.", 2000),
      words("On a mis deux heures à rentrer.", [32, 2170, 1016, 166], "patrick-hand", 68, rose),
      words("♥", [360, 2388, 360, 98], "body", 56, rose)),
  ];
}

export function sampleEpisode(sample: WebtoonSample): Comic {
  const story = {
    "la-septieme-vague": tide,
    "pas-une-miette": heist,
    "pas-une-miette-2": fairShare,
    "a-vol-de-papier": rain,
  }[sample.slug];
  return { title: sample.title, webtoon: true, pages: story(sample) };
}
