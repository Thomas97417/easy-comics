import type { ChapterDestination } from "@my-better-t-app/backend/agent/story-edits";
import { plotSchema } from "@my-better-t-app/backend/story-plan";
import { nextBeat } from "@my-better-t-app/backend/story-graph";
import { draftSearch } from "../project-groups";
import type { DraftSummary } from "../storage";
import type { StudioSearch } from "../studio-session";
import { chapterTitle, type ChapterLink } from "./chapter-drafts";
import type { StoryPlan } from "./plan";

export type ChapterChoice = { title: string; search: StudioSearch; draftKey?: string };
export const choiceKey = (item: ChapterChoice) => item.draftKey ?? item.search.projet ?? "";
export type ChapterRoute = {
  issue?: string; choices?: ChapterChoice[]; choice?: ChapterChoice; create?: boolean;
};
type Directory = {
  current: number; draftKey: string; links: ChapterLink[];
  series?: { _id: string; title: string; webtoon?: boolean; chapterCount: number };
  published?: { chapter: number; title: string; projectId: string }[];
  drafts?: DraftSummary[];
};

export function resolveChapter(directory: Directory, destination: ChapterDestination, selected?: string): ChapterRoute {
  const { current, series, published, links, drafts, draftKey } = directory;
  const { number, action } = destination;
  if (current !== destination.source || number === current)
    return { issue: "Le numéro du chapitre actif a changé. Demande une nouvelle proposition." };
  const choices: ChapterChoice[] = [];
  if (series && number <= series.chapterCount) {
    const item = published?.find(c => c.chapter === number);
    if (!item) return { issue: "Ce chapitre publié est indisponible dans l’atelier." };
    choices.push({ title: item.title, search: { projet: item.projectId } });
  } else if (series) {
    for (const draft of drafts ?? []) {
      if (draft.draftKey === draftKey) continue;
      const link = links.find(item => item.draftKey === draft.draftKey);
      if ((link?.number ?? series.chapterCount + 1) !== number) continue;
      choices.push({ title: draft.title, draftKey: draft.draftKey, search: draftSearch(draft, series) });
    }
  } else {
    const link = links.find(item => item.number === number);
    if (link) choices.push({ title: link.title, draftKey: link.draftKey,
      search: link.projectId ? { projet: link.projectId } : { brouillon: link.draftKey } });
  }
  if (!choices.length) {
    if (destination.confirmed && destination.confirmed !== destination.draftKey)
      return { issue: "Le brouillon validé n’est plus disponible." };
    if (action === "open") return { issue: "Ce chapitre est introuvable. Demande à l’agent de le créer." };
    return { create: true, choice: { title: chapterTitle(destination), draftKey: destination.draftKey,
      search: { brouillon: destination.draftKey, serie: series?._id, webtoon: series?.webtoon } } };
  }
  if (action === "create" && !choices.some(item => item.draftKey === destination.draftKey))
    return { issue: "Ce chapitre existe déjà. Demande à l’agent de l’ouvrir." };
  const confirmed = destination.confirmed;
  const choice = choices.length === 1 && !confirmed ? choices[0]
    : choices.find(item => choiceKey(item) === (confirmed ?? selected));
  if (confirmed && !choice) return { issue: "Le chapitre validé a changé." };
  return { choice, choices, issue: choice ? undefined : "Choisis le brouillon à ouvrir." };
}

// Un autre chapitre n'a pas été envoyé au modèle. Seules les nouvelles cartes
// relues peuvent être ajoutées, sans modifier les pages ou le texte existants.
export function appendChapter(current: StoryPlan, addition: StoryPlan, series: StoryPlan, number: number) {
  const ids = new Set(current.beats.map(beat => beat.id));
  const existing = addition.beats.filter(beat => ids.has(beat.id));
  if (existing.length && existing.length === addition.beats.length) return current;
  if (existing.length || addition.beats.some(beat => beat.pageId || (beat.seriesBeatId &&
      !series.beats.some(idea => idea.id === beat.seriesBeatId && (!idea.chapter || idea.chapter === number)))))
    throw new Error("Les cartes du chapitre ou de la série ont changé. Vérifie la trame.");
  const [main, ...extra] = addition.threads;
  const alreadyAdded = current.summary === addition.summary || current.summary.endsWith("\n\n" + addition.summary);
  const plan = {
    ...current, threads: [...current.threads, ...extra], beats: [...current.beats], links: [...current.links, ...addition.links],
    summary: alreadyAdded ? current.summary : [current.summary, addition.summary].filter(Boolean).join("\n\n"),
  };
  for (const { x: _x, y: _y, ...beat } of addition.beats) {
    plan.beats.push(nextBeat(plan, undefined, { ...beat, thread: beat.thread === main.id ? current.threads[0].id : beat.thread }));
  }
  if (!plotSchema.safeParse(plan).success) throw new Error("Ce chapitre n’a pas assez de place pour cette proposition.");
  return plan;
}
