"use node";
import { toolDefinition } from "@tanstack/ai";
import { z } from "zod";
import type { AgentContext } from "../../agent/commands";
import { chapterOverview } from "../../agent/narrative";
import { normalizeSearchText } from "../../search-text";
import type { Doc } from "../_generated/dataModel";
import type { Reference } from "./generation";

type Snapshot = Pick<Doc<"agentTurns">, "narrative" | "storyGuide" | "cards">;
type Entry = NonNullable<Snapshot["narrative"]>[number];

// Bound the overview independently of chapter length. readPage can fetch
// the complete saved excerpt. File IDs and fingerprints never leave the worker.
function overview(entry: Entry, limit: number) {
  const text = entry.summary || entry.excerpt;
  return {
    page: entry.page, source: entry.corrected ? "author" : entry.summary ? "summary" : "excerpt",
    text: text.length > limit ? text.slice(0, limit - 1) + "…" : text,
    hasPreview: !!entry.preview,
  };
}

function narrativeTools(context: AgentContext, story: Entry[], previews: Reference[]) {
  const chapter = chapterOverview(context, story);
  const pageNumber = z.number().int().max(context.pages.length);
  function read(entry: Entry) {
    const index = entry.preview ? previews.findIndex(p => p.file === entry.preview) : -1;
    return {
      page: entry.page, name: context.pages[entry.page - 1].name,
      summary: entry.summary, corrected: entry.corrected, excerpt: entry.excerpt,
      illustrated: entry.illustrated, getPagePreview: index >= 0 ? index + 1 : undefined,
    };
  }
  return [
    toolDefinition({
      name: "readChapter",
      description: "Relit le récit dans l’ordre. mode overview pour une vue d’ensemble, continue pour prolonger la fin du chapitre, fromPage uniquement si l’auteur désigne un autre départ. Donne page=0 sauf pour fromPage.",
      inputSchema: z.strictObject({
        mode: z.enum(["overview", "continue", "fromPage"]), page: pageNumber.min(0),
      }),
    }).server(({ mode, page }) => {
      const start = mode === "fromPage" ? page : chapter.lastStoryPage;
      if (mode !== "overview" && (!start || !story.some(p => p.page === start)))
        return { error: "Point de départ indisponible dans le récit partagé. Demande une précision." };
      const selected = mode === "fromPage" ? story.filter(p => p.page <= page) : story;
      const limit = Math.max(100, Math.floor(10_000 / selected.length));
      return {
        continueFrom: mode === "overview" ? undefined : start,
        pages: selected.map(p => overview(p, limit)),
        ending: selected.slice(-2).map(read),
      };
    }),
    toolDefinition({
      name: "readPage",
      description: "Consulte une page du récit par numéro dans le chapitre, avec extrait, résumé et numéro de zoom si son aperçu est joint.",
      inputSchema: z.strictObject({ page: pageNumber.min(1) }),
    }).server(({ page }) => {
      const entry = story.find(p => p.page === page);
      return entry ? read(entry) : { error: "Cette page ne contient pas de récit partagé." };
    }),
  ];
}

// Read exclusively from this request, including after a retry. The editor and
// the conversation settings may have changed since the author sent it.
export function chapterTools(context: AgentContext, turn: Snapshot, previews: Reference[]) {
  const story = turn.narrative ?? [];
  const sections = { ...context.storyPlan, guide: turn.storyGuide };
  const available = Object.entries(sections).flatMap(([key, text]) => text ? [key] : []);
  const cast = turn.cards?.filter(c => c.kind === "character") ?? [];
  return [
    ...(story.length ? narrativeTools(context, story, previews) : []),
    ...(available.length ? [toolDefinition({
      name: "readStoryPlan",
      description: "Consulte un extrait du scénario partagé ou le guide de l’univers. Sections disponibles " + available.join(", ") + ". Ces pistes ne sont pas forcément réalisées.",
      inputSchema: z.strictObject({ section: z.enum(["series", "chapter", "pages", "guide"]) }),
    }).server(({ section }) => {
      const text = sections[section];
      return text ? { section, text } : { error: "Extrait non partagé." };
    })] : []),
    ...(cast.length ? [toolDefinition({
      name: "readCharacters",
      description: "Retrouve une fiche de personnage et les mentions de son nom dans le récit partagé. Utilise son nom exact, ou une chaîne vide pour toutes les fiches actives.",
      inputSchema: z.strictObject({ name: z.string().max(200) }),
    }).server(({ name }) => {
      const characters = cast.flatMap(({ name: label, description, image }) => {
        const key = normalizeSearchText(label);
        if (name.trim() && normalizeSearchText(name) !== key) return [];
        const mentions = story.flatMap(p => key &&
          (" " + normalizeSearchText([p.summary, p.excerpt].join(" ")) + " ").includes(" " + key + " ") ? [p.page] : []);
        return [{ name: label, description, hasImage: !!image, mentions }];
      });
      return characters.length ? { characters } : { error: "Aucune fiche active pour ce nom." };
    })] : []),
  ];
}
