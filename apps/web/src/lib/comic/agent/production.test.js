import { seedFile, testBlob } from "@my-better-t-app/backend/testing/objects";
import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { act, cleanup, renderHook } from "@testing-library/react/pure";
import { useComicEditor } from "../../../hooks/use-comic-editor";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { flattenLayers } from "../layer-stack";
import { newPage } from "../model";
import { compose } from "./compose";

import { api, internal } from "@my-better-t-app/backend/convex/_generated/api";
import {
  agent,
  draftKey,
  sendArgs,
  restoreMocks,
  setup,
  provider,
} from "@my-better-t-app/backend/agent/fixtures";
import { readProject } from "./project";

function threeFrames(pageId, prefix) {
  const frames = [0, 1, 2].map((n) => ({ id: prefix + n }));
  return [
    { tool: "createLayout", pageId, layout: "strips", frames },
    ...frames.flatMap(({ id }, index) => [
      { tool: "generateImage", pageId, id, prompt: "Un train à la gare" },
      {
        tool: "addBubble",
        pageId,
        id: id + "speech",
        text: "En route !",
        preset: "dialogue",
        bounds: { x: 80, y: 70 + index * 440, width: 260, height: 120 },
      },
      {
        tool: "groupLayers",
        pageId,
        id: id + "group",
        ids: [id, id + "speech"],
        name: "Case " + (index + 1),
      },
    ]),
  ];
}
function plan(commands) {
  return { message: "Proposition", commands };
}

async function download(t, file) {
  const { bytes, type } = await t.run(async (ctx) => {
    const blob = await testBlob(ctx, file);
    return { type: blob.type, bytes: await blob.arrayBuffer() };
  });
  return new Blob([bytes], { type });
}

async function produce({ alice, t, queued, state }, comic, commands, selection = [], sources = []) {
  const calls = provider(plan(commands));
  const context = readProject(comic, comic.pages[0], new Set(selection));
  const id = await alice.mutation(agent.turns.send, {
    ...sendArgs,
    context: JSON.stringify(context),
    sources,
    requestId: crypto.randomUUID(),
    text: selection.length ? "Resserre le cadrage et change la bulle" : "Crée deux planches de trois cases",
  });
  await queued.shift()();
  expect(calls).toHaveLength(0);
  const proposal = (await state()).turns.at(-1);
  expect(proposal.status).toBe("approval");
  const proposed = JSON.parse(proposal.plan);
  compose(comic, proposal.scope, proposed, new Map(), true);
  await alice.mutation(agent.turns.approve, { id, changes: [] });
  while (queued.length) await queued.shift()();
  const turn = (await state()).turns.at(-1);
  expect(turn.status).toBe("ready");
  const drawings = proposed.commands.filter((c) => c.prompt);
  expect(calls).toHaveLength(drawings.length);
  const images = new Map();
  for (const [i, fileId] of turn.outputs.entries()) {
    const file = await t.query(internal.agent.files.lookup, { fileId, draftKey, ownerId: "alice" });
    images.set(drawings[i].id, await download(t, file));
  }
  const result = compose(comic, turn.scope, proposed, images);
  await alice.mutation(agent.turns.finish, { id, applied: true });
  return { ...result, outputs: turn.outputs };
}

test("deux planches depuis un brouillon, une retouche, édition manuelle, historique et réouverture", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>");
  const prior = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const first = newPage("Page 1");
  const comic = { title: "Voyage", pages: [first] };

  const initial = { comic, draftKey };
  const { result } = renderHook(() => useComicEditor({ initialDraft: initial }));
  try {
    await act(async () => {});
    const backend = await setup();
    const { t, alice } = backend;
    const commands = [
      ...threeFrames(first.id, "a"),
      { tool: "createPage", pageId: "second", name: "Page 2", width: 1000, height: 1400 },
      ...threeFrames("second", "b"),
    ];
    const composed = await produce(backend, comic, commands);
    expect(composed.outputs).toHaveLength(6);
    expect(comic.pages[0].layers).toEqual([]);
    act(() => result.current.change(() => composed.comic));
    expect(result.current.comic.pages).toHaveLength(2);
    act(() => result.current.undo());
    expect(result.current.comic).toEqual(comic);
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.redo());
    const page = result.current.comic.pages[0];
    const layers = flattenLayers(page.layers);
    expect(layers.map((l) => l.kind)).toEqual(["image", "bubble", "image", "bubble", "image", "bubble"]);
    const id = layers[2].id;
    const bubble = layers[3];
    const edited = await produce(
      backend,
      composed.comic,
      [
        { tool: "editImage", pageId: first.id, id, prompt: "Gros plan" },
        {
          tool: "updateLayer", pageId: first.id, id: bubble.id,
          patch: { preset: "thought", bubbleTail: { target: { x: 55, y: 56 } } },
        },
      ],
      [id, bubble.id],
      [{ layerId: id, file: composed.outputs[1] }],
    );
    expect(edited.outputs).toHaveLength(1);
    expect(composed.outputs).not.toContain(edited.outputs[0]);
    act(() => result.current.change(() => edited.comic));
    expect(result.current.layers[0]).toBe(layers[0]);
    expect(result.current.layers[3].bubbleStyle.shape).toBe("cloud");
    expect(result.current.layers[3].bubbleStyle.tailReach).toBeGreaterThan(0);
    expect(edited.comic.pages[1]).toBe(composed.comic.pages[1]);
    act(() => result.current.updateLayer(bubble.id, { x: 200 }));
    expect(result.current.layers[3].x).toBe(200);
    act(() => result.current.undo());
    expect(result.current.layers[3].x).toBe(80);
    act(() => result.current.redo());
    const archive = encodeComicFile(result.current.comic);
    const original = await t.run((ctx) => seedFile(ctx, archive));
    const { project } = await t.mutation(internal.comicProjects.store, {
      original,
      draftKey,
      pageCount: 2,
      title: comic.title,
      ownerId: "alice",
      revision: 0,
    });
    const reopened = await alice.query(api.comicProjects.getMine, { projectId: project._id });
    const messages = await alice.query(agent.studio.messages, {
      draftKey: reopened.draftKey,
      paginationOpts: { cursor: null, numItems: 10 },
    });
    expect(messages.page.map((turn) => turn.status)).toEqual(["applied", "applied"]);
    const stored = await t.query(internal.comicProjects.getOwned, {
      projectId: project._id,
      ownerId: "alice",
    });
    const saved = await decodeComicFile(await download(t, stored.original));
    const savedLayers = flattenLayers(saved.pages[0].layers);
    expect(saved.pages[0].layers[1].kind).toBe("group");
    expect(savedLayers[2].source.type).toBe("image/png");
    expect(await savedLayers[2].source.arrayBuffer()).toEqual(
      await result.current.layers[2].source.arrayBuffer(),
    );
    expect(flattenLayers(saved.pages[1].layers)).toHaveLength(6);
    expect(savedLayers[3].x).toBe(200);
    expect(savedLayers[3].bubbleStyle).toEqual(result.current.layers[3].bubbleStyle);
    expect(result.current.draftKey).toBe(draftKey);
  } finally {
    restoreMocks();
    cleanup();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
});
