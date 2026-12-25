import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { mount, project, series, setupProjectTabs } from "@/components/studio/projects/project-tabs-test-utils";
import { releaseTime, releaseTimestamp } from "@/lib/comic/release-time";
import { newSequence } from "@/lib/comic/webtoon";

setupProjectTabs();

async function openRelease() {
  window.PointerEvent ??= window.MouseEvent;
  const cloud = await import("@/lib/comic/cloud");
  const draft = { ...project, webtoon: true, targetSeries: series._id };
  spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: draft.title, webtoon: true, pages: [newSequence(0, "scene")] });
  const publish = spyOn(cloud, "publishSavedComic").mockImplementation(async (_, options) => ({ scheduledAt: options.publishAt }));
  const { ui, button } = await mount(draft, "/atelier?projet=" + draft._id, draft.title, { series: { ...series, webtoon: true } });
  fireEvent.click(button("Publier"));
  const dialog = within(await ui.findByRole("dialog", { name: "Publier un chapitre" }));
  const toggle = await dialog.findByRole("switch", { name: "Programmer la sortie" });
  fireEvent.click(toggle);
  const submit = dialog.getByRole("button", { name: "Programmer le chapitre" });
  async function pick(name, value) {
    const field = dialog.getByRole("combobox", { name });
    fireEvent.click(field);
    const option = await ui.findByRole("option", { name: value });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(field.textContent).toContain(value);
  }
  return { ui, dialog, submit, toggle, pick, publish };
}

test("le calendrier et les menus 24 h programment à la minute choisie en heure locale", async () => {
  const { ui, dialog, submit, pick, publish } = await openRelease();
  expect(submit.disabled).toBe(true);
  fireEvent.click(dialog.getByRole("button", { name: "Choisir une date" }));
  const calendar = within(await ui.findByRole("dialog", { name: "Date de sortie" }));
  await calendar.findByRole("button", { name: "Demain" });
  expect(calendar.getAllByRole("columnheader", { hidden: true })[0].textContent).toBe("lu");
  expect(calendar.getByRole("button", { name: "Aller au mois précédent" }).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(calendar.getByRole("button", { name: "Demain" }));
  expect(submit.disabled).toBe(true);
  await pick("Heures", "19");
  await pick("Minutes", "32");
  expect(publish).not.toHaveBeenCalled();
  await act(async () => fireEvent.click(submit));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(19, 32, 0, 0);
  expect(publish.mock.calls[0][1]).toMatchObject({ seriesId: series._id, publishAt: tomorrow.getTime() });
});

test("un horaire passé bloque la programmation et la désactivation rétablit la publication immédiate", async () => {
  const { ui, dialog, submit, toggle, pick, publish } = await openRelease();
  fireEvent.click(dialog.getByRole("button", { name: "Choisir une date" }));
  fireEvent.click(await ui.findByRole("button", { name: "Aujourd’hui" }));
  await pick("Heures", "00");
  expect(dialog.getByRole("alert").textContent).toContain("futures");
  expect(submit.disabled).toBe(true);
  fireEvent.click(toggle);
  expect(dialog.queryByRole("combobox", { name: "Minutes" })).toBeNull();
  expect(dialog.getByRole("button", { name: "Publier le chapitre" }).disabled).toBe(false);
  expect(publish).not.toHaveBeenCalled();
});

test("la reprise d’une programmation conserve la date locale, y compris à minuit", () => {
  const at = new Date(2031, 0, 1, 0, 7).getTime();
  expect(releaseTime(at)).toMatchObject({ hour: 0, minute: 7 });
  expect(releaseTimestamp(releaseTime(at))).toBe(at);
  const winter = Date.parse("2027-10-31T02:30:00+01:00");
  expect(releaseTimestamp(releaseTime(winter))).toBe(winter);
  expect(releaseTimestamp({ minute: 0 })).toBeUndefined();
});
