import { expect, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { chapters, delayedPage, mockSeries, mount, project, series, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

const saved = { ...project, targetSeries: series._id, updatedAt: 1 };

async function openPicker({ button, ui }) {
  fireEvent.click(button("Ouvrir un projet"));
  return within(await ui.findByRole("dialog"));
}

function search(picker, value) {
  const input = picker.getByRole("searchbox");
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: value.at(-1) });
}

test("une série regroupe les chapitres numérotés et les brouillons locaux et du compte", async () => {
  await mockSeries([saved]);
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), {
    draftKey, comic: { title: "L’éclosion", targetSeries: series._id, pages: [newPage("Dans la forêt")] },
  });
  const view = await mount(project, "/atelier", "L’orage", { series, chapters: [...chapters].reverse(), drafts: [saved] });
  const picker = await openPicker(view);
  const group = picker.getByRole("button", { name: /Le Dernier Dragon/ });
  expect(group.textContent).toContain("2 chapitres · 2 brouillons");
  expect(group.getAttribute("aria-expanded")).toBe("false");
  expect(picker.queryByText("L’éclosion")).toBeNull();
  fireEvent.click(group);
  const entries = picker.getAllByRole("button", { name: /Ch\. [12]|L’éclosion|Le rivage/ });
  expect(entries.map((item) => item.textContent)).toMatchObject([
    expect.stringContaining("Ch. 1 · Le sommet des cendres"), expect.stringContaining("Ch. 2 · Sous la coquille"),
    expect.stringContaining("L’éclosionBrouillon"), expect.stringContaining("Le rivageBrouillon"),
  ]);
  fireEvent.click(group);
  await waitFor(() => expect(picker.queryByText("L’éclosion")).toBeNull());
  fireEvent.click(group);
  fireEvent.click(picker.getByRole("button", { name: /L’éclosion/ }));
  await view.selected("L’éclosion");
  expect(view.router.state.location.search).toMatchObject({ brouillon: draftKey, serie: series._id });
  expect(view.button(/Dans la forêt.*calque/)).toBeTruthy();

  const drafts = await openPicker(view);
  fireEvent.click(drafts.getByRole("button", { name: "Brouillons" }));
  fireEvent.click(drafts.getByRole("button", { name: /Le Dernier Dragon/ }));
  expect(drafts.queryByRole("button", { name: /Sous la coquille/ })).toBeNull();
  expect(drafts.getByRole("button", { name: /L’éclosion.*Actif/ })).toBeTruthy();
  fireEvent.click(drafts.getByRole("button", { name: /Le rivage/ }));
  await view.selected(saved.title);
  expect(view.router.state.location.search.projet).toBe(saved._id);
});

test("la recherche déplie une série, filtre ses chapitres et réutilise l’onglet trouvé", async () => {
  await mockSeries();
  const [first, second] = chapters;
  const view = await mount(first, "/atelier?projet=" + first._id, first.title, { series, chapters });
  const picker = await openPicker(view);
  search(picker, "dragon");
  expect(picker.getByRole("button", { name: /Le Dernier Dragon/ }).getAttribute("aria-expanded")).toBe("true");
  expect(picker.getByRole("button", { name: /Sous la coquille/ })).toBeTruthy();
  search(picker, "Chapitre 2");
  expect(picker.queryByRole("button", { name: /Le sommet des cendres/ })).toBeNull();
  fireEvent.click(picker.getByRole("button", { name: /Sous la coquille/ }));
  await view.selected(second.title);
  const back = await openPicker(view);
  search(back, "cendres");
  fireEvent.click(back.getByRole("button", { name: /Le sommet des cendres.*Ouvert/ }));
  await view.selected(first.title);
  expect(view.ui.getAllByRole("tab")).toHaveLength(2);
});

test("les chapitres répartis sur plusieurs pages sont tous préchargés avant l’ouverture", async () => {
  const first = delayedPage();
  const next = delayedPage();
  first.resolve([chapters[1]], "suite");
  const view = await mount(project, "/atelier", "L’orage", {
    series, queries: { "comicProjects:studioList": first, "comicProjects:studioList:suite": next },
  });
  await waitFor(() => expect(next.listeners.size).toBeGreaterThan(0));
  fireEvent.click(view.button("Ouvrir un projet"));
  expect(view.ui.queryByRole("dialog")).toBeNull();
  await act(async () => next.resolve([saved, chapters[0]]));
  const picker = within(await view.ui.findByRole("dialog"));
  const group = picker.getByRole("button", { name: /Le Dernier Dragon/ });
  expect(group.textContent).toContain("2 chapitres · 1 brouillon");
  fireEvent.click(group);
  expect(picker.getAllByRole("button", { name: /Ch\. [12]|Le rivage/ })).toHaveLength(3);
});

test("les séries homonymes restent distinctes et un brouillon seul conserve sa série", async () => {
  const localSeries = { ...series, _id: "autre" };
  const draftKey = crypto.randomUUID();
  await writeDraft(draftStorageKey(draftKey), {
    draftKey, comic: { title: "Prologue", targetSeries: localSeries._id, pages: [newPage("Page 1")] },
  });
  const headers = delayedPage();
  const view = await mount(project, "/atelier", "L’orage", { series, chapters, queries: { "comicSeries:studioList": headers } });
  fireEvent.click(view.button("Ouvrir un projet"));
  expect(view.ui.queryByRole("dialog")).toBeNull();
  await act(async () => headers.resolve([series, localSeries]));
  const picker = within(await view.ui.findByRole("dialog"));
  const groups = picker.getAllByRole("button", { name: /Le Dernier Dragon/ });
  expect(groups).toHaveLength(2);
  fireEvent.click(picker.getByRole("button", { name: /Le Dernier Dragon.*1 brouillon/ }));
  expect(picker.getByRole("button", { name: /Prologue/ })).toBeTruthy();
  expect(picker.queryByRole("button", { name: /Sous la coquille/ })).toBeNull();
});
