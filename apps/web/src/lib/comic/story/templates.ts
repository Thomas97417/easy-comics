import type { Comic } from "../model";
import { rightToLeft } from "../spreads";
import { scriptLines } from "../script";
import { stepX, stepY, type Beat, type StoryPlan, type StoryLink } from "./plan";

type Seed = [title: string, type: Beat["type"], question: string, column: number, row: number];
type Pattern = {
  title: string;
  threads: string[];
  beats: Seed[];
  links: [number, number, StoryLink["relation"]][];
};

export const patterns: Pattern[] = [
  {
    title: "Fils croisés", threads: ["La quête", "Le secret"],
    beats: [
      ["La promesse", "Scène", "Que promet ton personnage, et à qui ?", 0, 0],
      ["Le premier obstacle", "Tournant", "Qu’est-ce qui menace sa promesse ?", 1, 0],
      ["Le secret", "Indice", "Que sait le lecteur avant le héros ?", 1, 1],
      ["Le choix", "Révélation", "Comment le secret change-t-il sa décision ?", 2, 0],
    ],
    links: [[0, 1, "Provoque"], [0, 2, "En parallèle"], [1, 3, "Puis"], [2, 3, "Résout"]],
  },
  {
    title: "Trois actes", threads: ["Fil principal"],
    beats: [
      ["Le désir", "Scène", "Que veut ton personnage à tout prix ?", 0, 0],
      ["L’épreuve", "Tournant", "À quoi devra-t-il renoncer ?", 1, 0],
      ["La conséquence", "Résolution", "Qu’est-ce qui a changé pour toujours ?", 2, 0],
    ],
    links: [[0, 1, "Provoque"], [1, 2, "Puis"]],
  },
  {
    title: "Kishōtenketsu", threads: ["Fil principal", "Contrepoint"],
    beats: [
      ["Ki · Introduction", "Scène", "Quel geste installe le quotidien ?", 0, 0],
      ["Shō · Développement", "Scène", "Quel détail se répète avec une variation ?", 1, 0],
      ["Ten · Bascule", "Tournant", "Quelle nouvelle perspective surprend le lecteur ?", 1, 1],
      ["Ketsu · Conclusion", "Résolution", "Quelle image réunit les deux points de vue ?", 2, 1],
    ],
    links: [[0, 1, "Puis"], [1, 2, "Puis"], [2, 3, "Puis"], [0, 3, "Prépare"]],
  },
];

export function startPattern(pattern: Pattern): Omit<StoryPlan, "summary"> {
  const threads = pattern.threads.map((name, i) => ({
    id: crypto.randomUUID(), name, color: i ? "mint" as const : "coral" as const,
  }));
  const beats = pattern.beats.map(([title, type, body, column, row]) => ({
    id: crypto.randomUUID(), title, type, body, character: "", thread: threads[row].id, x: column * stepX, y: row * stepY,
  }));
  return { threads, beats, links: pattern.links.map(([from, to, relation]) => ({
    from: beats[from].id, to: beats[to].id, relation,
  })) };
}

export function fromPages(comic: Comic, thread: string) {
  const beats = comic.pages.map((page, index): Beat => {
    const first = scriptLines(page, rightToLeft(comic)).find(line => !line.layer.hidden && line.text.trim());
    return {
      id: crypto.randomUUID(), thread, type: "Scène", character: "", pageId: page.id,
      title: (page.scene?.split(/\r?\n/, 1)[0] || first?.text || page.name).slice(0, 140),
      body: "", x: (index % 4) * stepX, y: Math.floor(index / 4) * stepY,
    };
  });
  const links: StoryLink[] = beats.slice(1).map((beat, i) => ({ from: beats[i].id, to: beat.id, relation: "Puis" }));
  return { beats, links };
}
