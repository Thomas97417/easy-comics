import { maxSequenceHeight, maxWebtoonGap, webtoonWidth } from "../comic-file";
import { coverHeight, maximumCoverOffset, maximumPageMargin, pageFormats, sequenceRhythms } from "../page-settings";
import type { AgentCommand } from "./commands";
import { ensure } from "./layer-validation";

export type PageCommand = Extract<AgentCommand, { tool: "createPage" | "updatePage" }>;

export function pagePresets(webtoon = false) {
  return webtoon
    ? { width: webtoonWidth, minHeight: 1, maxHeight: maxSequenceHeight, maxGapAfter: maxWebtoonGap,
      gapAfter: Object.fromEntries(sequenceRhythms), coverHeight: coverHeight(webtoonWidth) }
    : { formats: pageFormats, minSize: 200, maxSize: 4000 };
}

export function pageChanges(command: PageCommand) {
  const { tool, pageId, ...body } = command;
  const { cover, ...settings } = "patch" in body ? body.patch : body;
  return { settings, makeCover: cover === true || settings.coverOffset !== undefined };
}

export function validatePageCommand(
  command: PageCommand, page: { width: number; height: number }, webtoon = false,
) {
  const { settings, makeCover } = pageChanges(command);
  const options = command.tool === "createPage" ? command : command.patch;
  ensure(makeCover || Object.keys(settings).length > 0, "Précisez les réglages à modifier.");
  if (webtoon) {
    ensure(page.width === webtoonWidth, "Une séquence Webtoon doit faire 1080 px de large.");
    ensure((settings.coverOffset ?? 0) <= maximumCoverOffset(page),
      `Décalage de couverture limité à ${maximumCoverOffset(page)} px pour cette séquence.`);
  } else {
    ensure(page.height >= 200, "Une planche doit mesurer au moins 200 px de haut.");
    ensure(settings.gapAfter === undefined && settings.coverOffset === undefined && options.cover === undefined,
      "L’espace entre séquences et la couverture de chapitre sont réservés aux webtoons.");
  }
  ensure((settings.margin ?? 0) <= maximumPageMargin(page),
    `Marge limitée à ${maximumPageMargin(page)} px pour ces dimensions.`);
  return makeCover;
}
