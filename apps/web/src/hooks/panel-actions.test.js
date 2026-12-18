import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { act, renderHook } from "@testing-library/react/pure";
import { newEffect, newSound, sounds, tones } from "@/lib/comic/graphics/styles";
import { newPage, newPanel } from "@/lib/comic/model";
import { cuts } from "@/lib/comic/panels/geometry";
import { useComicEditor } from "./use-comic-editor";

test("réunir, détacher, découper et annuler sans perdre les calques du brouillon", async () => {
  const dom = new JSDOM("<!doctype html>");
  const prior = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const page = newPage("Planche");
  const frame = newPanel(page);
  const tone = newEffect(page, tones[0], frame);
  const sound = newSound(page, sounds[0], frame);
  page.layers = [frame, tone, sound];
  const initialDraft = { comic: { title: "Test", pages: [page] }, draftKey: "test-panels" };
  const { result, unmount } = renderHook(() => useComicEditor({ initialDraft }));
  try {
    await act(async () => {});
    act(() => result.current.selectEntries([tone.id, frame.id]));
    expect(result.current.canClip).toBe(true);
    act(() => result.current.clipSelection());
    expect(result.current.panel.group.layers).toEqual([frame, tone]);
    act(() => result.current.selectLayer(sound.id));
    act(() => result.current.attachLayer(frame.id));
    expect(result.current.frame.id).toBe(frame.id);
    expect(result.current.panel.group.layers).toHaveLength(3);
    act(() => result.current.moveLayerOut(sound.id));
    expect(result.current.page.layers[1].id).toBe(sound.id);
    act(() => result.current.undo());
    act(() => result.current.addPanelText("bubble"));
    expect(result.current.layer.kind).toBe("bubble");
    const before = result.current.page;
    act(() => result.current.cutPanel({ ...cuts[0], gap: 14 }));
    expect(result.current.page.layers).toHaveLength(2);
    act(() => result.current.undo());
    expect(result.current.page).toBe(before);
    act(() => result.current.redo());
    expect(result.current.page.layers).toHaveLength(2);
    act(() => result.current.undo());
    act(() => result.current.addToPanel(frame.id, [newEffect(page, tones[1], frame)]));
    expect(result.current.layer.id).toBe(frame.id);
    expect(page.layers).toEqual([frame, tone, sound]);
  } finally {
    unmount();
    dom.window.close();
    Object.assign(globalThis, prior);
  }
});
