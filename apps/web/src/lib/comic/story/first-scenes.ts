import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { newPage, type Comic } from "../model";
import { newSequence } from "../webtoon";
import { emptyPlan } from "./plan";
import { fromPages } from "./templates";

export function canStartFromScenario(comic: Comic) {
  const [first] = comic.pages;
  return comic.pages.length === 1 && !first.layers.length && !first.scene?.trim() && !comic.plot?.beats.length;
}

export function firstScenes(comic: Comic) {
  if (!canStartFromScenario(comic) || !comic.scenario?.trim()) return;
  const [first] = comic.pages;
  const scenes = comic.scenario.split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map(line => line.trim()).filter(Boolean);
  if (scenes.length > maxComicPages) return { error: `Regroupe les paragraphes pour ne pas dépasser ${maxComicPages} scènes.` };

  // Ne générer les identifiants qu’au clic. Le chapitre garde son format, sa première page et ses fils.
  function create(thread: string) {
    const pages = scenes.map((scene, index) => {
      const page = index === 0 ? first : comic.webtoon ? newSequence(index) : newPage(`Page ${index + 1}`, first);
      return { ...page, scene };
    });
    const threads = comic.plot?.threads ?? emptyPlan.threads;
    const plot = { threads, ...fromPages({ ...comic, pages }, thread) };
    return { ...comic, pages, plot };
  }
  return { count: scenes.length, create };
}
