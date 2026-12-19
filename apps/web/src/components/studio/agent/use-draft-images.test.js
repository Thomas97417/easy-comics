import { expect, test } from "bun:test";
import { act, renderHook } from "@testing-library/react/pure";
import { draftImageInputs, layerImage } from "@/lib/comic/agent/annotation-images";
import { newImage, newPage, newText } from "@/lib/comic/model";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { useDraftImages } from "./use-draft-images";

setupProjectDom();

test("une suggestion et une annotation sur la même case partagent la miniature et son retrait", () => {
  const page = newPage("Ouverture");
  const frame = newImage(page, new File(["image"], "Le signal.png"), { naturalWidth: 450, naturalHeight: 140 });
  const group = { kind: "group", panel: true, name: "Le signal", layers: [frame, newText(page, "text")], id: "case" };
  page.layers.push(group);
  const { result, rerender } = renderHook((notes) => useDraftImages("bd", notes), { initialProps: [] });
  act(() => result.current.attach(page, [group]));
  expect(result.current.chat.items.map((item) => item.title)).toEqual(["Le signal"]);
  expect(result.current.batch.items).toHaveLength(0);
  rerender([layerImage(page.id, frame, 1)]);
  expect(result.current.batch.items).toEqual(result.current.chat.items);
  expect(result.current.chat.images).toHaveLength(1);
  expect(draftImageInputs(page, result.current.chat.images).sources).toEqual([frame]);

  act(() => result.current.chat.remove(0));
  rerender([layerImage(page.id, frame, 0)]);
  expect(result.current.chat.images).toEqual([]);
  expect(result.current.batch.images).toEqual([]);
  rerender([]);
  rerender([layerImage(page.id, frame, 0)]);
  expect(result.current.chat.items).toHaveLength(1);
  rerender([]);
  expect(result.current.chat.items).toHaveLength(0);
});

test("une illustration enregistrée reste liée au découpage et un envoi par la barre exclut les suggestions du chat", () => {
  const page = newPage("Ouverture");
  const image = newImage(page, new File(["image"], "Le signal.png"), { naturalWidth: 450, naturalHeight: 140 });
  page.layers.push(image);
  const saved = { id: "fichier", index: 2, file: "fichier", label: "Découpage · Case 3" };
  const { result } = renderHook(() => useDraftImages("bd", [saved]));
  act(() => result.current.attach(page, [image]));
  expect(result.current.chat.items).toHaveLength(2);
  expect(result.current.batch.items[0].source).toEqual({ kind: "saved", file: "fichier", draftKey: "bd" });
  expect(draftImageInputs(page, result.current.batch.images)).toEqual({
    selected: new Set(), sources: [], attachments: [], annotations: [{ index: 2, file: "fichier" }],
  });
  act(() => result.current.batch.remove(0));
  expect(result.current.batch.items).toEqual([]);
  expect(result.current.chat.items.map((item) => item.title)).toEqual(["Le signal"]);
});
