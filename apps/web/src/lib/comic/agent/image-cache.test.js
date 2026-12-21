import { afterEach, expect, jest, mock, spyOn, test } from "bun:test";
import { QueryClient, QueryObserver } from "@tanstack/react-query";

const previous = {
  VITE_CONVEX_URL: process.env.VITE_CONVEX_URL,
  VITE_CONVEX_SITE_URL: process.env.VITE_CONVEX_SITE_URL,
};
process.env.VITE_CONVEX_URL = "http://localhost:3210";
process.env.VITE_CONVEX_SITE_URL = "http://localhost:3211";
const files = await import("./files");
const { agentImageQuery, readAgentImage, watchAgentImages } = await import("./image-cache");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

afterEach(() => {
  mock.restore();
  jest.useRealTimers();
});

function setup(limit) {
  const client = new QueryClient();
  const session = { client, owner: "alice", sessionId: "one" };
  const close = watchAgentImages(session, limit);
  const fetch = spyOn(files, "fetchImage").mockImplementation(async (_, file) => new Blob([file]));
  return {
    fetch, close,
    load: (file, signal) => readAgentImage(session, "draft", file, signal),
    get: file => client.getQueryData(agentImageQuery(session, "draft", file).queryKey),
    observe: file => new QueryObserver(client, agentImageQuery(session, "draft", file)).subscribe(() => {}),
  };
}

test("les dix minutes démarrent au départ du dernier lecteur et sont renouvelées à chaque consultation", async () => {
  jest.useFakeTimers();
  const { load, get, observe, close, fetch } = setup();
  const tenMinutes = 600_000;
  try {
    const blob = await load("page");
    const hide = observe("page");
    const closePreview = observe("page");
    hide();
    jest.advanceTimersByTime(tenMinutes * 2);
    expect(get("page")).toBe(blob);
    closePreview();
    jest.advanceTimersByTime(tenMinutes - 1);
    expect(await load("page")).toBe(blob);
    jest.advanceTimersByTime(tenMinutes - 1);
    expect(get("page")).toBe(blob);
    jest.advanceTimersByTime(1);
    expect(get("page")).toBeUndefined();
    expect(await load("page")).not.toBe(blob);
    expect(fetch).toHaveBeenCalledTimes(2);
  } finally {
    close();
  }
});

test("le plafond en octets évince les images inactives les moins récemment utilisées et ignore les fichiers trop grands", async () => {
  const { load, get, observe, close } = setup(6);
  try {
    const first = await load("aa");
    await load("bbb");
    await load("aa");
    await load("cccc");
    expect(get("bbb")).toBeUndefined();
    expect(get("aa")).toBe(first);
    const hide = observe("aa");
    await load("dddddd");
    expect(get("cccc")).toBeUndefined();
    expect(get("aa")).toBe(first);
    expect((await load("oversize")).size).toBe(8);
    expect(get("oversize")).toBeUndefined();
    expect(get("dddddd")).toBeDefined();
    hide();
    expect(get("dddddd")).toBeUndefined();
    expect(get("aa")).toBe(first);
  } finally {
    close();
  }
});

test("annuler une insertion ne coupe pas la requête partagée avec un aperçu", async () => {
  const { load, get, observe, close, fetch } = setup();
  const { promise, resolve } = Promise.withResolvers();
  fetch.mockReturnValueOnce(promise);
  const controller = new AbortController();
  try {
    const hide = observe("page");
    const loadPage = load("page", controller.signal);
    controller.abort();
    expect(fetch.mock.calls[0][2].aborted).toBe(false);
    const blob = new Blob(["page"]);
    resolve(blob);
    await expect(loadPage).rejects.toMatchObject({ name: "AbortError" });
    expect(get("page")).toBe(blob);
    expect(fetch).toHaveBeenCalledTimes(1);
    hide();
  } finally {
    close();
  }
});

test("la fermeture de session interrompt aussi une lecture sans aperçu à l’écran", async () => {
  const { load, get, close, fetch } = setup();
  const { promise, resolve } = Promise.withResolvers();
  fetch.mockReturnValueOnce(promise);
  const download = load("page");
  close();
  expect(fetch.mock.calls[0][2].aborted).toBe(true);
  resolve(new Blob(["ancienne session"]));
  await expect(download).rejects.toMatchObject({ silent: true });
  expect(get("page")).toBeUndefined();
});
