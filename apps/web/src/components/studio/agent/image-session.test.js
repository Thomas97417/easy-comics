import { expect, spyOn, test } from "bun:test";
import { createElement } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, waitFor } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";

const previous = {
  VITE_CONVEX_URL: process.env.VITE_CONVEX_URL,
  VITE_CONVEX_SITE_URL: process.env.VITE_CONVEX_SITE_URL,
};
process.env.VITE_CONVEX_URL = "http://localhost:3210";
process.env.VITE_CONVEX_SITE_URL = "http://localhost:3211";
const { AgentImageProvider } = await import("./image-session");
const { SavedImage } = await import("./thumbnail");
const files = await import("@/lib/comic/agent/files");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

test("les images et transferts en cours sont isolés et purgés au changement de compte, de session ou à la déconnexion", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const saved = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window, document: window.document });
  const client = new QueryClient();
  client.setQueryData(["catalogue"], "public");
  const pending = Promise.withResolvers();
  const fetch = spyOn(files, "fetchImage")
    .mockResolvedValueOnce(new Blob(["alice"]))
    .mockReturnValueOnce(pending.promise)
    .mockResolvedValueOnce(new Blob(["bob"]))
    .mockResolvedValueOnce(new Blob(["session suivante"]));
  const release = spyOn(URL, "revokeObjectURL");
  const view = (owner, sessionId, file) => createElement(QueryClientProvider, { client },
    createElement(AgentImageProvider, { owner, sessionId },
      file && createElement(SavedImage, { draftKey: "shared", file, alt: "Illustration" })));
  const images = () => client.getQueriesData({ queryKey: ["agent-image"] });
  try {
    const ui = render(view("alice", "one", "image"));
    const src = () => ui.container.querySelector("img")?.src;
    await waitFor(() => expect(src()).toStartWith("blob:"));
    const alice = src();
    ui.rerender(view("alice", "one"));
    expect(release).toHaveBeenCalledWith(alice);
    ui.rerender(view("alice", "one", "image"));
    await waitFor(() => expect(src()).toStartWith("blob:"));
    expect(fetch).toHaveBeenCalledTimes(1);
    ui.rerender(view("bob", "two", "image"));
    expect(src()).toBeUndefined();
    expect(client.getQueriesData({ queryKey: ["agent-image", "alice"] })).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(2);
    ui.rerender(view());
    expect(fetch.mock.calls[1][2].aborted).toBe(true);
    await act(async () => pending.resolve(new Blob(["trop tard"])));
    expect(images()).toHaveLength(0);
    ui.rerender(view("bob", "three", "image"));
    await waitFor(() => expect(src()).toStartWith("blob:"));
    expect(await images()[0][1].text()).toBe("bob");
    ui.rerender(view("bob", "four", "image"));
    await waitFor(() => expect(src()).toStartWith("blob:"));
    expect(images()).toHaveLength(1);
    expect(await images()[0][1].text()).toBe("session suivante");
    ui.rerender(view(undefined, undefined, "image"));
    expect(src()).toBeUndefined();
    expect(images()).toHaveLength(0);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(client.getQueryData(["catalogue"])).toBe("public");
  } finally {
    cleanup();
    client.clear();
    fetch.mockRestore();
    release.mockRestore();
    window.close();
    Object.assign(globalThis, saved);
  }
});
