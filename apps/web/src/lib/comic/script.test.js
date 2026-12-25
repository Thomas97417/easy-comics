import { expect, test } from "bun:test";
import { adaptWebtoon } from "./adapt-webtoon";
import { joinDialogue } from "./bubbles/double";
import { newBubble } from "./bubbles/presets";
import { newPage, newPanel, newText } from "./model";
import { decodeComicFile, encodeComicFile } from "./project-file";
import { editScriptLine, lineKey, scriptLines, scriptMatches, scriptText } from "./script";

test("les dialogues suivent les cases, y compris en manga, sans inverser les répliques d’une bulle double", () => {
  const page = newPage("Entrée");
  function panel(x, text, preset) {
    const frame = newPanel(page, { x, y: 0, width: 400, height: 600 });
    const bubble = { ...newBubble(page, preset), x, y: x > 100 ? 240 : 70, text };
    return { kind: "group", id: crypto.randomUUID(), panel: true, name: "Case", layers: [frame, bubble] };
  }
  const left = panel(10, "Gauche");
  const right = panel(510, "Droite\n\nSuite", "double");
  const sound = { ...newText(page, "text"), sound: {}, text: "Boum", y: 720, hidden: true };
  page.layers = [sound, right, left];
  expect(scriptLines(page, false).map(l => l.text)).toEqual(["Gauche", "Droite", "Suite", "Boum"]);
  const manga = { title: "Test", pages: [page], readingDirection: "rtl" };
  const lines = scriptLines(page, true);
  expect(lines.map(l => l.text)).toEqual(["Droite", "Suite", "Gauche", "Boum"]);
  expect(scriptMatches(manga, { kind: "sound", query: "" }).pages.get(page.id).lines).toEqual(new Set([lineKey(lines[3])]));
  expect(scriptText(manga)).toContain("Dialogue — Droite\nDialogue — Suite\nDialogue — Gauche\n[Masqué] Onomatopée — Boum");
});

test("corriger un échange dans une case préserve les paragraphes, la mise en page et les deux personnages", async () => {
  const page = newPage("Le départ");
  const bubble = { ...newBubble(page, "double"), ...joinDialogue("Oui.", "Pourquoi ?"), secondFontSize: 24 };
  const frame = newPanel(page);
  page.layers = [{ kind: "group", id: "g", panel: true, name: "Case 1", locked: false, layers: [frame, bubble] }];
  page.scene = "À la gare";
  const [a, b] = scriptLines(page, false);
  const first = "Non…\n\nAttends.";
  let edited = editScriptLine(page, a, "text", first);
  edited = editScriptLine(edited, b, "text", "Trop tard.");
  edited = editScriptLine(edited, b, "speaker", " Lou ");
  edited = editScriptLine(edited, a, "speaker", "Tom");
  expect(edited.layers[0].layers[0]).toBe(frame);
  expect(edited.layers[0].layers[1]).toEqual({
    ...bubble, ...joinDialogue(first, "Trop tard."), speaker: "Tom", secondSpeaker: "Lou",
  });
  const comic = { title: "Le quai", scenario: "Retrouvailles", pages: [edited] };
  const restored = await decodeComicFile(encodeComicFile(comic));
  expect(scriptText(restored)).toBe("Le quai\n\nScénario\nRetrouvailles\n\nLe départ\nÀ la gare\nTom — Non…\n\nAttends.\nLou — Trop tard.\n");
  expect(scriptText(adaptWebtoon(restored, "whole"))).toContain("Retrouvailles\n\nLe départ\nÀ la gare\nTom — Non…");
  const notes = scriptMatches(restored, { query: "", kind: "scenario" });
  expect(notes.scenario).toBe(true);
  expect(notes.pages.get(page.id)).toEqual({ scene: true, lines: new Set() });
  expect(scriptMatches(restored, { query: "lou", kind: "bubble" }).pages.get(page.id).lines).toEqual(new Set([lineKey(b)]));
  expect(editScriptLine(edited, b, "text", "Trop tard.")).toBe(edited);
});

test("les verrous de calque et de groupe sont respectés même en édition directe", () => {
  const page = newPage("Scène");
  page.layers = [
    { ...newText(page, "text"), locked: true },
    { kind: "group", id: "g", name: "Case 2", locked: true, layers: [newBubble(page)] },
  ];
  for (const line of scriptLines(page, false)) {
    expect(line.locked).toBe(true);
    expect(editScriptLine(page, line, "text", "Autre")).toBe(page);
    expect(editScriptLine(page, line, "speaker", "Marin")).toBe(page);
  }
});
