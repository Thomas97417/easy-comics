import { expect, spyOn, test } from "bun:test";
import { project, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { newPage } from "./model";
import { encodeComicFile } from "./project-file";
import { currentDraftKey, draftStorageKey, readDraft, writeDraft } from "./storage";

setupProjectDom();

const cloudKey = "cloud:" + project._id;
const comic = { title: "Titre du manifeste", pages: [newPage("Locale")] };
const cloud = { projectId: project._id, ownerId: project.ownerId, revision: project.revision, clean: true };
const draft = { draftKey: project.draftKey, comic, cloud };

test("la sauvegarde indique la taille UTF-8 du manifeste réellement envoyé", async () => {
  const { saveComicDraft } = await import("./cloud");
  const transfer = await import("./transfer");
  const stage = spyOn(transfer, "uploadFiles").mockResolvedValue(["reservation"]);
  const request = spyOn(transfer, "request").mockResolvedValue(Response.json(project));
  try {
    await saveComicDraft({ ...comic, title: "L’été à 🚲" }, project.draftKey, 3);
    const file = stage.mock.calls[0][1][0];
    const length = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0);
    expect(request.mock.calls[0][1]).toMatchObject({ manifestSize: String(length), upload: "reservation" });
    expect(length).toBe(file.size - 4);
  } finally {
    request.mockRestore();
    stage.mockRestore();
  }
});

test("la publication envoie les titres du chapitre et de la série séparément", async () => {
  const { publishSavedComic } = await import("./cloud");
  const transfer = await import("./transfer");
  const render = spyOn(await import("./export"), "pageImage").mockResolvedValue(new Blob(["page"]));
  const stage = spyOn(transfer, "uploadFiles").mockResolvedValue(["reservation"]);
  const request = spyOn(transfer, "request").mockResolvedValue(Response.json({ publicationId: "chapitre" }));
  try {
    await writeDraft(cloudKey, draft);
    const progress = [];
    await publishSavedComic(project, { chapterTitle: "La fugue", seriesTitle: "Le Phare en fuite", description: "" },
      state => progress.push(state));
    expect(progress).toEqual([{ phase: "preparing", completed: 1, total: 1 }, { phase: "finalizing" }]);
    const [path, , { body }] = request.mock.calls[0];
    expect(path).toBe("/comics/publication");
    expect(body.get("chapterTitle")).toBe("La fugue");
    expect(body.get("seriesTitle")).toBe("Le Phare en fuite");
  } finally {
    request.mockRestore();
    stage.mockRestore();
    render.mockRestore();
  }
});

async function setup() {
  const { loadComicDraft } = await import("./cloud");
  const { versionSource } = await import("./versions");
  const request = spyOn(await import("./transfer"), "request").mockImplementation(async () =>
    new Response(encodeComicFile({ ...comic, pages: [newPage("Distante")] })));
  return { loadComicDraft, versionSource, request };
}

for (const key of [cloudKey, currentDraftKey, draftStorageKey(project.draftKey)]) {
  test("réutilise la copie synchronisée sans transfert depuis " + key, async () => {
    const { loadComicDraft, versionSource, request } = await setup();
    await writeDraft(key, draft);
    expect(await loadComicDraft(project)).toEqual({ ...comic, title: project.title });
    const version = { id: "v1", title: "Titre archivé", sourceRevision: project.revision };
    expect(await versionSource(project, version)).toEqual({ ...comic, title: version.title });
    const restored = await versionSource(project, { ...version, draftTitle: "Nom privé" });
    expect(restored.title).toBe("Nom privé");
    expect(request).not.toHaveBeenCalled();
    expect((await readDraft(key)).comic.title).toBe(comic.title);
    const previous = await versionSource(project, { ...version, sourceRevision: undefined });
    expect(previous.pages[0].name).toBe("Distante");
    expect(previous.title).toBe(version.title);
    expect(request).toHaveBeenCalledTimes(1);
  });
}

test("les modifications locales, autres comptes, autres projets et anciennes révisions restent isolés", async () => {
  const { loadComicDraft, request } = await setup();
  for (const change of [{ clean: false }, { ownerId: "autre" }, { projectId: "autre" }, { revision: 0 }]) {
    await writeDraft(cloudKey, { ...draft, cloud: { ...cloud, ...change } });
    const result = await loadComicDraft(project);
    expect(result.pages[0].name).toBe("Distante");
    expect(result.title).toBe(project.title);
    expect((await readDraft(cloudKey)).comic.pages[0].name).toBe("Locale");
  }
  expect(request).toHaveBeenCalledTimes(4);
});

test("une annulation interrompt la lecture avant tout accès réseau", async () => {
  const { loadComicDraft, request } = await setup();
  const controller = new AbortController();
  const result = loadComicDraft(project, controller.signal);
  controller.abort();
  await expect(result).rejects.toMatchObject({ name: "AbortError" });
  expect(request).not.toHaveBeenCalled();
});

test("les changements de titre et de série confirmés par le serveur conservent les pages de la révision précédente", async () => {
  const { loadComicDraft, request } = await setup();
  const { localProject } = await import("./local-project");
  await writeDraft(cloudKey, draft);
  const renamed = { ...project, revision: 3, archiveRevision: 1, title: "Troisième titre", targetSeries: "school" };
  expect(await loadComicDraft(renamed)).toEqual({ ...comic, title: renamed.title, targetSeries: "school" });
  expect((await localProject(renamed, "studio")).draft.cloud.revision).toBe(3);
  expect(request).not.toHaveBeenCalled();
  for (const archiveRevision of [2, undefined]) {
    const updated = await loadComicDraft({ ...renamed, archiveRevision });
    expect(updated.pages[0].name).toBe("Distante");
    expect(updated.targetSeries).toBe("school");
  }
});
