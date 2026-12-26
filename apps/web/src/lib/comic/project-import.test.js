import { afterEach, beforeEach, expect, test } from "bun:test";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { newImage, newPage, newText } from "./model";
import { sampleComic, sampleWebtoon } from "./sample";
import { encodeComicFile } from "./project-file";
import { duplicateDraft, moveDraft } from "./draft-folders";
import { copyTitle, importProject } from "./project-import";
import { draftStorageKey, listLocalDrafts, readDraft, removeProjectCache, writeDraft } from "./storage";

let previous;
beforeEach(() => {
  previous = { indexedDB: globalThis.indexedDB, IDBKeyRange: globalThis.IDBKeyRange };
  Object.assign(globalThis, { indexedDB: new IDBFactory(), IDBKeyRange });
});
afterEach(async () => {
  await new Promise(resolve => { indexedDB.deleteDatabase("easy-comics").onsuccess = resolve; });
  Object.assign(globalThis, previous);
});

test("un fichier .comic conserve les calques imbriqués, l’image et le sens de lecture dans une nouvelle copie", async () => {
  const page = newPage("Page 1");
  const image = newImage(page, new File(["image"], "test.png", { type: "image/png" }), { naturalWidth: 800, naturalHeight: 600 });
  const text = { ...newText(page, "bubble"), text: "Au revoir" };
  page.layers = [{ kind: "group", name: "Case", id: "g", locked: true, layers: [image, text] }];
  const file = encodeComicFile({ title: "Manga", targetSeries: "series", readingDirection: "rtl", firstPageAlone: true, pages: [page] });
  const first = await importProject(file);
  const second = await importProject(file);
  expect(second.brouillon).not.toBe(first.brouillon);
  const { comic, cloud } = await readDraft(draftStorageKey(first.brouillon));
  expect(cloud).toBeUndefined();
  expect(comic.targetSeries).toBeUndefined();
  expect(comic).toMatchObject({ firstPageAlone: true, readingDirection: "rtl" });
  const [group] = comic.pages[0].layers;
  expect(group.locked).toBe(true);
  expect(group.layers[1]).toEqual(text);
  expect(await group.layers[0].source.text()).toBe("image");
  expect((await listLocalDrafts()).length).toBe(2);
});

test("les exemples BD et webtoon restent modifiables après import et un fichier cassé ne crée rien", async () => {
  for (const comic of [sampleComic, sampleWebtoon]) {
    const { brouillon, webtoon } = await importProject(encodeComicFile(comic));
    expect(webtoon).toBe(comic.webtoon);
    expect((await readDraft(draftStorageKey(brouillon))).comic.pages).toEqual(comic.pages);
  }
  const broken = { ...sampleComic, pages: [{ ...sampleComic.pages[0], layers: [{ id: "x", kind: "text" }] }] };
  await expect(importProject(encodeComicFile(broken))).rejects.toThrow();
  await expect(importProject(new Blob(["corrompu"]))).rejects.toThrow();
  expect(await listLocalDrafts()).toHaveLength(2);
  expect(copyTitle("A".repeat(120))).toHaveLength(120);
});

test("nettoyer le cache du compte épargne les autres comptes et les imports locaux", async () => {
  const comic = sampleComic;
  const project = { ownerId: "alice", projectId: "a", revision: 1, clean: true };
  await writeDraft("cloud:a", { draftKey: "a", comic, cloud: project });
  await writeDraft("cloud:b", { draftKey: "b", comic, cloud: { ...project, ownerId: "bob", projectId: "b" } });
  const { brouillon } = await importProject(encodeComicFile(comic));
  await removeProjectCache({ ownerId: "alice" });
  expect(await readDraft("cloud:a")).toBeUndefined();
  expect(await readDraft("cloud:b")).toBeTruthy();
  expect(await readDraft(draftStorageKey(brouillon))).toBeTruthy();
});

test("les dossiers locaux isolent les archives, restaurent la bonne copie et refusent un état périmé", async () => {
  const { brouillon } = await importProject(encodeComicFile(sampleComic));
  const [active] = await listLocalDrafts();
  const copied = await duplicateDraft(active);
  expect(copied.brouillon).not.toBe(brouillon);
  await expect(moveDraft(active, undefined, "purge")).rejects.toThrow();
  await expect(moveDraft({ ...active, updatedAt: 0 }, undefined, "trash")).rejects.toThrow();
  await moveDraft(active, undefined, "archive");
  expect((await listLocalDrafts()).map(row => row.draftId)).toEqual([copied.brouillon]);
  const [archived] = await listLocalDrafts(undefined, "archive");
  await moveDraft(archived, "archive", "trash");
  expect(await listLocalDrafts(undefined, "archive")).toHaveLength(0);
  const [trashed] = await listLocalDrafts(undefined, "trash");
  await moveDraft(trashed, "trash", "restore");
  expect((await readDraft(draftStorageKey(brouillon))).comic.pages).toEqual(sampleComic.pages);
  await moveDraft(active, undefined, "trash");
  await moveDraft(trashed, "trash", "purge");
  expect(await listLocalDrafts(undefined, "trash")).toHaveLength(0);
  expect(await readDraft(draftStorageKey(copied.brouillon))).toBeTruthy();
});
