import { expect, test } from "bun:test";
import { creationGroups, groupSummary, releaseDate } from "./creations";

const first = { _id: "alpha", title: "Soleil" };
const second = { _id: "beta", title: "Soleil" };
const empty = { _id: "gamma", title: "Lune", webtoon: true };
const series = [first, second, empty];
const live = { _id: "a", seriesId: second._id, targetSeries: first._id, publicationId: "pub-a", chapter: 1, updatedAt: 9 };
const scheduled = { _id: "b", seriesId: second._id, targetSeries: first._id, scheduledAt: 1800000000000, updatedAt: 8 };
const pending = { _id: "c", targetSeries: first._id, updatedAt: 7 };
const offline = { _id: "d", seriesId: second._id, publicationId: "pub-d", publicationIsPrivate: true, chapter: 4, updatedAt: 6 };
const unknown = { _id: "e", targetSeries: "inconnue", updatedAt: 5 };
const wrongFormat = { _id: "f", targetSeries: empty._id, updatedAt: 4 };
const free = { _id: "g", webtoon: true, updatedAt: 3 };
const projects = [live, scheduled, pending, offline, unknown, wrongFormat, free];

test("la série de publication ou de programmation prime sur la cible du brouillon, même à titres identiques", () => {
  const groups = creationGroups(projects, series);
  expect(groups).toEqual([
    { series: second, projects: [scheduled, offline, live] },
    { series: first, projects: [pending] },
    { series: empty, projects: [] },
    { projects: [unknown, wrongFormat, free] },
  ]);
  expect(groupSummary(groups[0])).toBe(`BD · 1 chapitre en ligne · 1 hors ligne · Sortie le ${releaseDate(scheduled.scheduledAt)}`);
  expect(groupSummary(groups[1])).toBe("BD · 1 brouillon");
  expect(groupSummary(groups[3])).toBe("3 projets");
});

test("les filtres de visibilité et de format gardent chaque projet dans son groupe", () => {
  expect(creationGroups(projects, series, { visibility: "scheduled" })).toEqual([{ series: second, projects: [scheduled] }]);
  expect(creationGroups(projects, series, { visibility: "public" })).toEqual([{ series: second, projects: [live] }]);
  expect(creationGroups(projects, series, { visibility: "private", format: "webtoon" })).toEqual([{ projects: [free] }]);
  expect(creationGroups(projects, series, { visibility: "private", format: "planches" })).toEqual([
    { series: second, projects: [scheduled, offline] }, { series: first, projects: [pending] }, { projects: [unknown, wrongFormat] },
  ]);
  expect(creationGroups([], [])).toEqual([]);
});
