import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { seriesStatuses, validRange, type SeriesCriteria, type SeriesTag } from "@my-better-t-app/backend/series-tags";
import { comicChapters, comicPages } from "./format";
import { criteriaSearch, positiveBound } from "./series-criteria";
import { exactSeriesTag } from "./series-tag-search";
import type { TagFilter } from "./series-sort";

const operator = /^(-?tags?|genres?|chapitres?|pages?|statut)\s*:\s*/i;
const number = /^(>=|<=|=|>|<|≥|≤)?\s*(\d+)(?=\s|$)/;
const tagValue = /^(?:"([^"]*)"|«([^»]*)»|([^"«\s]+))(?=\s|$)/;
const quote = (value: string) => value.includes(" ") ? `"${value}"` : value;
type Pending = "tag" | "-tag" | "statut" | "chapitres" | "pages";

export function tagToken(tag: SeriesTag, exclude = false) {
  return `${exclude ? "-" : ""}tag:${quote(tag)}`;
}

export function catalogTokenLabel(token: string) {
  const [key, value] = token.replaceAll('"', "").split(":");
  if (key === "-tag") return `Sans ${value}`;
  if (key === "chapitres" || key === "pages") {
    const [, op, n] = number.exec(value)!;
    const count = key === "pages" ? comicPages(Number(n)) : comicChapters(Number(n));
    return op === "=" ? count : `${op.replace(">=", "≥").replace("<=", "≤")} ${count}`;
  }
  return value;
}

export function parseCatalogSearch(input: string) {
  let rest = input.trim();
  const active = operator.test(rest);
  let text = active ? "" : rest;
  const tags = new Map<SeriesTag, TagFilter>();
  const criteria: SeriesCriteria = {};
  const tokens: string[] = [];
  let pending: Pending | undefined;
  let error: string | undefined;
  while (active && rest) {
    const prefix = operator.exec(rest);
    if (!prefix) {
      text = rest;
      pending = "tag";
      break;
    }
    const key = prefix[1]!.toLowerCase();
    rest = rest.slice(prefix[0].length);
    if (key.startsWith("chapitre") || key.startsWith("page")) {
      const pages = key.startsWith("page");
      const op = pages ? "pages" : "chapitres";
      const match = number.exec(rest);
      if (!match) {
        pending = op;
        if (rest && !/^(?:>=?|<=?|=|≥|≤)$/.test(rest)) error = "Saisissez un nombre entier positif.";
        break;
      }
      const sign = match[1] || "=";
      const n = positiveBound(match[2]);
      if (!n) { error = "Les nombres doivent être des entiers à partir de 1."; break; }
      const min = pages ? "minPages" : "minChapters";
      const max = pages ? "maxPages" : "maxChapters";
      if (!["<", "<=", "≤"].includes(sign)) criteria[min] = Math.max(criteria[min] ?? 1, n + Number(sign === ">"));
      if (![">", ">=", "≥"].includes(sign)) criteria[max] = Math.min(criteria[max] ?? Infinity, n - Number(sign === "<"));
      tokens.push(op + ":" + sign + n);
      rest = rest.slice(match[0].length).trimStart();
    } else if (key === "statut") {
      const match = /^(?:"([^"]*)"|(en\s+(?:cours|pause)|[^\s"]+))(?=\s|$)/i.exec(rest);
      const status = match && seriesStatuses.find(s => normalizeSearchText(s) === normalizeSearchText(match[1] ?? match[2]!));
      if (!status) { pending = "statut"; break; }
      if (criteria.releaseStatus && criteria.releaseStatus !== status) { error = "Choisissez un seul statut."; break; }
      criteria.releaseStatus = status;
      tokens.push("statut:" + quote(status));
      rest = rest.slice(match![0].length).trimStart();
    } else {
      const match = tagValue.exec(rest);
      const tag = match && exactSeriesTag(match[1] ?? match[2] ?? match[3]!);
      const exclude = key.startsWith("-");
      if (!tag) { pending = exclude ? "-tag" : "tag"; break; }
      if (tags.has(tag) && tags.get(tag)!.startsWith("-") !== exclude) {
        error = "Un tag ne peut pas être inclus et exclu à la fois.";
        break;
      }
      if (!tags.has(tag)) tokens.push(tagToken(tag, exclude));
      tags.set(tag, exclude ? `-${tag}` : tag);
      rest = rest.slice(match![0].length).trimStart();
    }
  }
  if (!validRange(criteria.minChapters, criteria.maxChapters) || !validRange(criteria.minPages, criteria.maxPages)) {
    error = "Le minimum ne peut pas dépasser le maximum.";
  }
  const query = active && !pending ? "" : rest.replace(/^["«]|["»]$/g, "");
  const search = { vue: "series" as const, ...(tags.size > 0 && { tags: [...tags.values()].join(",") }), ...criteriaSearch(criteria) };
  return { active, tokens, pending, error, text, query, tags, criteria, search, ready: active && !error && !pending && !!tokens.length };
}

export type CatalogSearch = ReturnType<typeof parseCatalogSearch>;
