import { cardText } from "@my-better-t-app/backend/story-content";
import type { PlanContext } from "@my-better-t-app/backend/story-plan";
import { mentionedPages } from "@my-better-t-app/backend/agent/narrative";
import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import type { Comic, ComicPage } from "../model";
import { scriptLines } from "../script";
import { rightToLeft } from "../spreads";
import { beatTitle, chapterPlan, type Beat, type StoryPlan } from "./plan";

export type StorySource = { plan: StoryPlan; title?: string; chapter?: number };
const clip = (value: string, limit: number) => value.length <= limit ? value : value.slice(0, limit - 1) + "…";

function outline(plan: StoryPlan, anchor: (b: Beat) => number | undefined, targets: Set<number>,
  query: string, wide: boolean, series: boolean, budget: number, origins?: Set<string>) {
  const thread = (beat: Beat) => plan.threads.find(t => t.id === beat.thread)?.name ?? "";
  const matches = (word: string) => {
    const phrase = normalizeSearchText(word);
    return phrase.length > 1 && (" " + query + " ").includes(" " + phrase + " ");
  };
  const score = (beat: Beat) => {
    const position = anchor(beat);
    return (origins?.has(beat.id) ? 10 : 0) +
      (matches(beatTitle(beat)) ? 9 : matches(beat.character) || matches(thread(beat)) ? 6 : 0) +
      (position && targets.has(position) ? 5 : 0);
  };
  const ranked = plan.beats.map(beat => ({ beat, score: score(beat) }));
  const main = new Set(ranked.filter(item => item.score).map(item => item.beat.id));
  const related = new Set(plan.links.flatMap(link => main.has(link.to) ? [link.from]
    : main.has(link.from) && wide ? [link.to] : []));
  const selected = ranked.map(({ beat, score }) => ({ beat,
    priority: score || (related.has(beat.id) ? 3 : wide ? 2 : 0),
  })).filter(item => item.priority).sort((a, b) => b.priority - a.priority || a.beat.x - b.beat.x);
  const chosen: Beat[] = [];
  const linkBudget = selected.length > 1 && plan.links.length ? Math.floor(budget * .2) : 0;
  let remaining = budget - linkBudget;
  const lines: string[] = [];
  if (plan.summary.trim()) {
    const summary = clip(plan.summary, selected.length ? Math.floor(budget * .42) : budget);
    remaining -= summary.length;
    lines.push(summary);
  }
  for (const { beat } of selected) {
    if (remaining < 80) break;
    const position = anchor(beat);
    const label = position && (series ? "Ch. " : "P. ") + position;
    const line = [thread(beat), label, beat.type, beat.title, beat.character, cardText(beat.body)].filter(Boolean).join(" · ");
    const value = clip(line, Math.min(remaining, main.has(beat.id) ? 850 : 340));
    chosen.push(beat);
    lines.push(value);
    remaining -= value.length + 1;
  }
  const byId = new Map(chosen.map(beat => [beat.id, beat]));
  const links = plan.links.flatMap(link => {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    return from && to ? [beatTitle(from) + " → " + link.relation + " → " + beatTitle(to)] : [];
  });
  if (links.length) lines.push(clip(links.join("\n"), linkBudget));
  return clip(lines.join("\n"), budget);
}

// Extraits de travail du scénariste. Les fiches de référence et la mémoire illustrée
// conservent leurs propres réglages de partage.
export function planContext(comic: Comic, active: ComicPage, series: StorySource | undefined, request: string): PlanContext | undefined {
  const query = normalizeSearchText(request);
  const targets = mentionedPages(query.replace(/\b(?:pages?|planches?|sequences?)(?: n)?\b/g, "page"));
  const wholeSeries = /\b(serie|saga|tome|arcs?|chapitres)\b/.test(query);
  const wholeChapter = wholeSeries || /\b(tout le chapitre|chapitre entier)\b/.test(query) ||
    (!targets.size && /\b(chapitre|scenario|intrigue|coherence|fils?|denouement|suite|rythme|trame|decoupage)\b/.test(query));
  if (!wholeChapter && /\b(opacite|polices?|couleurs?|pivote|redimensionne|calques?|alignement|marges?|pixels?|contraste)\b/.test(query)
    && !/\b(scene|histoire|dialogue|personnage|recit)\b/.test(query)) return;
  const pageNumbers = new Map(comic.pages.map((p, index) => [p.id, index + 1]));
  if (!targets.size) targets.add(pageNumbers.get(active.id) ?? 1);
  const chapters = new Set(Array.from(query.matchAll(/\bchapitre (\d{1,4})\b/g), m => Number(m[1])));
  if (!chapters.size && series?.chapter) chapters.add(series.chapter);
  const plan = chapterPlan(comic);
  const origins = new Set(plan.beats.flatMap(b => b.seriesBeatId &&
    (wholeChapter || b.pageId && targets.has(pageNumbers.get(b.pageId) ?? 0)) ? [b.seriesBeatId] : []));
  const undated = !series?.plan.beats.some(b => b.chapter);
  const seriesText = series && outline(series.plan, b => b.chapter, chapters, query, wholeSeries || undated, true, 3350, origins);
  const chapter = outline(plan, b => b.pageId ? pageNumbers.get(b.pageId) : undefined, targets, query, wholeChapter, false, 5000);
  const pages = comic.pages.flatMap((page, index) => {
    const targeted = targets.has(index + 1);
    if (!targeted && !wholeChapter) return [];
    const lines = scriptLines(page, rightToLeft(comic)).filter(l => !l.layer.hidden && l.layer.opacity && l.text.trim());
    const dialogue = lines.map(l => [l.speaker, l.text].filter(Boolean).join(" — ")).join("\n");
    // Les textes simples de la page active figurent déjà dans readProject.layers.
    if (!page.scene && page.id === active.id && !lines.some(l => l.speaker) && !wholeChapter) return [];
    const content = [page.scene, dialogue].filter(Boolean).join("\n");
    return content ? [{ targeted, text: clip(`#${index + 1} · ${page.name}\n${content}`, targeted ? 1900 : 360) }] : [];
  }).sort((a, b) => Number(b.targeted) - Number(a.targeted)).map(p => p.text).join("\n\n");
  if (!seriesText && !chapter && !pages) return;
  return {
    series: seriesText ? clip([series?.title, seriesText].filter(Boolean).join("\n"), 3600) : undefined,
    chapter: chapter ? clip([series?.chapter && "Chapitre " + series.chapter, chapter].filter(Boolean).join("\n"), 5200) : undefined,
    pages: pages ? clip(pages, 4600) : undefined,
  };
}

// Les serveurs antérieurs à storyPlan n’acceptent aucun champ de contexte supplémentaire.
// Dans ce cas, l’auteur peut prévisualiser le bloc joint au message et le désactiver.
export function legacyPlan(context: PlanContext, available: number) {
  const intro = "\n\n[Notes de scénario privées, pour référence uniquement. Préserve les révélations à venir.]";
  const parts = [["Série", context.series], ["Chapitre", context.chapter], ["Pages", context.pages]]
    .filter(([, value]) => value);
  const limit = Math.floor((available - intro.length) / parts.length) - 16;
  if (!parts.length || limit < 48) return "";
  return intro + parts.map(([label, value]) => "\n" + label + " — " + clip(value!, limit)).join("");
}
