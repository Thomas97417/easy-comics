import { afterEach, expect, mock, spyOn, test } from "bun:test";
import { QueryClient } from "@tanstack/react-query";
import { getFunctionName } from "convex/server";
import * as storage from "./storage";
import * as rendering from "./export";

const url = process.env.VITE_CONVEX_URL;
const site = process.env.VITE_CONVEX_SITE_URL;
process.env.VITE_CONVEX_URL = "http://localhost:3210";
process.env.VITE_CONVEX_SITE_URL = "http://localhost:3211";
const cloud = await import("./cloud");
const transfer = await import("./transfer");
const { loadThumbnail, prefetchThumbnails, thumbnailQuery } = await import("./thumbnail");
if (url === undefined) delete process.env.VITE_CONVEX_URL;
else process.env.VITE_CONVEX_URL = url;
if (site === undefined) delete process.env.VITE_CONVEX_SITE_URL;
else process.env.VITE_CONVEX_SITE_URL = site;

const project = { _id: "project", ownerId: "alice", revision: 3 };
const ref = { ownerId: "alice", projectId: "project", revision: 3 };
const image = new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" });
const signal = new AbortController().signal;

afterEach(() => mock.restore());

function setup(local) {
  spyOn(transfer, "uploadFiles").mockResolvedValue(["r2-id"]);
  spyOn(globalThis, "fetch").mockImplementation(async () => new Response(image));
  spyOn(storage, "readThumbnail").mockResolvedValue(local);
  const write = spyOn(storage, "writeThumbnail").mockResolvedValue();
  const download = spyOn(cloud, "loadComicDraft").mockResolvedValue({ pages: ["Première page"] });
  const render = spyOn(rendering, "pageImage").mockResolvedValue(image);
  const client = {
    action: mock(async () => "https://files.test/thumbnail"),
    mutation: mock(async () => {}),
  };
  return { client, download, write, render };
}

test("un nouvel appareil récupère la miniature privée sans ouvrir le brouillon", async () => {
  const { client, write, download, render } = setup();
  const blob = await loadThumbnail(client, { ...project, hasThumbnail: true }, signal);
  expect(await blob.arrayBuffer()).toEqual(await image.arrayBuffer());
  expect(getFunctionName(client.action.mock.calls[0][0])).toBe("comicProjects:getThumbnail");
  expect(client.action.mock.calls[0][1]).toEqual({ projectId: "project", revision: 3 });
  expect(write).toHaveBeenCalledWith(ref, blob);
  expect(download).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();
  expect(client.mutation).not.toHaveBeenCalled();
});

test("une miniature locale existante alimente le serveur sans téléchargement", async () => {
  const { client, download } = setup(image);
  expect(await loadThumbnail(client, project, signal)).toBe(image);
  expect(await loadThumbnail(client, { ...project, hasThumbnail: true }, signal)).toBe(image);
  await Promise.resolve();
  expect(client.mutation).toHaveBeenCalledTimes(1);
  expect(getFunctionName(client.mutation.mock.calls[0][0])).toBe("comicProjects:saveThumbnail");
  expect(client.mutation.mock.calls[0][1]).toEqual({
    projectId: "project", revision: 3, image: "r2-id",
  });
  expect(client.action).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
});

test("renommer conserve les caches de la couverture, modifier l’archive les invalide", async () => {
  const { client, download } = setup(image);
  const renamed = { ...project, archiveRevision: project.revision, revision: 4, hasThumbnail: true };
  const key = item => thumbnailQuery(client, item).queryKey;
  expect(key(renamed)).toEqual(key(project));
  expect(key({ ...project, revision: 5 })).not.toEqual(key(project));
  expect(await loadThumbnail(client, renamed, signal)).toBe(image);
  expect(storage.readThumbnail).toHaveBeenCalledWith(ref);
  expect(download).not.toHaveBeenCalled();
  expect(client.action).not.toHaveBeenCalled();
});

test("une ancienne création sans miniature génère sa couverture même si le cache local est plein", async () => {
  const { client, write, download, render } = setup();
  write.mockRejectedValue(new Error("Stockage plein"));
  expect(await loadThumbnail(client, project, signal)).toBe(image);
  expect(download).toHaveBeenCalledWith(project, signal);
  expect(render).toHaveBeenCalledWith("Première page", "image/jpeg", { maxSide: 600, quality: 0.85 });
  await Promise.resolve();
  expect(client.mutation).toHaveBeenCalledTimes(1);
});

test("le survol partage les miniatures visibles sans ouvrir les archives ni lire un autre compte", async () => {
  const { client, download } = setup();
  const queries = new QueryClient();
  const current = { ...project, hasThumbnail: true };
  try {
    prefetchThumbnails(queries, client, "alice", [
      current,
      { ...project, _id: "legacy" },
      { ...current, ownerId: "bob" },
      { ...current, _id: "offscreen" },
    ]);
    expect(queries.isFetching()).toBe(1);
    const data = await queries.fetchQuery(thumbnailQuery(client, current));
    expect(await data.arrayBuffer()).toEqual(await image.arrayBuffer());
    expect(client.action).toHaveBeenCalledTimes(1);
    expect(client.mutation).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  } finally {
    queries.clear();
  }
});

test("une miniature R2 introuvable ne déclenche pas le téléchargement de l’archive", async () => {
  const { client, download, render } = setup();
  client.action.mockResolvedValue(null);
  await expect(loadThumbnail(client, { ...project, hasThumbnail: true }, signal)).rejects.toThrow("indisponible");
  expect(client.mutation).not.toHaveBeenCalled();
  expect(transfer.uploadFiles).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
  expect(render).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
});

test("la miniature du brouillon local est dessinée sans envoi et ne lit pas une copie liée à un compte", async () => {
  const { client, download, render } = setup();
  const item = { draftId: crypto.randomUUID(), draftKey: crypto.randomUUID(), updatedAt: 12 };
  const draft = { draftKey: item.draftKey, comic: { pages: [{ layers: [{}] }] } };
  const read = spyOn(storage, "readDraft").mockResolvedValue(draft);
  const local = thumbnailQuery(client, item);
  expect(await local.queryFn({ signal })).toBe(image);
  expect(read).toHaveBeenCalledWith(storage.draftStorageKey(item.draftId));
  expect(thumbnailQuery(client, { ...item, updatedAt: 13 }).queryKey).not.toEqual(local.queryKey);
  read.mockResolvedValue({ ...draft, cloud: ref });
  expect(await local.queryFn({ signal })).toBeNull();
  expect(render).toHaveBeenCalledTimes(1);
  expect(download).not.toHaveBeenCalled();
  expect(client.action).not.toHaveBeenCalled();
  expect(transfer.uploadFiles).not.toHaveBeenCalled();
});
