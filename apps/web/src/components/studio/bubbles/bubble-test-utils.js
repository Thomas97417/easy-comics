import { spyOn } from "bun:test";
import * as paint from "@/lib/comic/paint";
import { mount } from "../projects/project-tabs-test-utils";

export async function studio() {
  let layers;
  spyOn(paint, "paintPage").mockImplementation((canvas, page) => {
    if (canvas.getAttribute("aria-label") === "Planche Ouverture") layers = page.layers;
    return true;
  });
  const { ui, button } = await mount();
  const canvas = ui.getByRole("img", { name: "Planche Ouverture" });
  return { ui, button, canvas, painted: () => layers };
}
