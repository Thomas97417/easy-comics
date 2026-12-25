import { beforeEach, expect, spyOn, test } from "bun:test";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";

setupProjectDom();

beforeEach(async () => {
  const auth = await import("@/lib/auth-client");
  spyOn(auth, "authClient").convex = { token: async () => ({ data: { token: "test" } }) };
});

test("la progression compte les fichiers terminés et l’envoi attend une seule fois après un 429", async () => {
  const { uploadFiles } = await import("./transfer");
  const uploads = Array.from({ length: 6 }, (_, i) => ({ id: String(i), url: "https://storage.test/" + i }));
  const pages = uploads.map(({ id }) => new Blob([id], { type: "image/jpeg" }));
  const progress = [];
  let attempts = 0;
  let active = 0;
  let peak = 0;
  fetch.mockImplementation(async (url, options) => {
    if (String(url).includes("/comics/upload")) {
      if (!attempts++) return Response.json({}, { status: 429, headers: { "Retry-After": "0.001" } });
      return Response.json({ uploads });
    }
    if (options?.method === "PUT") {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
      return new Response();
    }
    throw new Error("Requête inattendue");
  });
  const result = await uploadFiles("publication", pages, "draft", { onProgress: state => progress.push(state) });
  expect(attempts).toBe(2);
  expect(peak).toBe(4);
  expect(result).toEqual(uploads.map(item => item.id));
  const counts = phase => Array.from({ length: 7 }, (_, completed) => ({ phase, completed, total: 6 }));
  expect(progress).toEqual([
    ...counts("checking"), { phase: "reserving" }, { phase: "waiting" }, { phase: "reserving" }, ...counts("uploading"),
  ]);
});

test("une réponse incertaine du serveur ne rejoue pas automatiquement la publication", async () => {
  const { request } = await import("./transfer");
  let attempts = 0;
  fetch.mockImplementation(async url => {
    expect(String(url)).toContain("/comics/publication");
    attempts++;
    return Response.json({ error: "Inaccessible" }, { status: 503, headers: { "Retry-After": "1" } });
  });
  await expect(request("/comics/publication", {}, { method: "POST" }, () => {})).rejects.toThrow("Inaccessible");
  expect(attempts).toBe(1);
});
