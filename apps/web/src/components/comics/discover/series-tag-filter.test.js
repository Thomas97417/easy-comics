import { expect, test } from "bun:test";
import { seriesTags } from "@my-better-t-app/backend/series-tags";
import { fireEvent, render, within } from "@testing-library/react/pure";
import { createElement, useState } from "react";
import { withDom } from "./discover-test-utils";
import { ActiveSeriesTags, SeriesTagPanel } from "./series-tag-filter";

test("les tags du panneau et les raccourcis mobiles partagent la sélection et la limite de trois tags", () => {
  withDom(() => {
    function Filters() {
      const [tags, onChange] = useState(["Enquête"]);
      return createElement("div", null,
        createElement(SeriesTagPanel, { tags, onChange }),
        tags.length > 0 && createElement(ActiveSeriesTags, { tags, onChange }));
    }

    const ui = render(createElement(Filters));
    const panel = within(ui.getByRole("complementary", { name: "Filtrer les séries par tags" }));
    const button = (name) => panel.getByRole("button", { name });
    expect(button("Enquête").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(button("Action"));
    fireEvent.click(button("Science-fiction"));
    expect(panel.getByText("3 / 3")).toBeTruthy();
    expect(button("Aventure").disabled).toBe(true);
    fireEvent.click(ui.getByRole("button", { name: "Retirer le tag Action" }));
    expect(button("Action").getAttribute("aria-pressed")).toBe("false");
    expect(button("Aventure").disabled).toBe(false);
    fireEvent.click(button("Aventure"));
    fireEvent.click(button("Enquête"));
    expect(ui.queryByRole("button", { name: "Retirer le tag Enquête" })).toBeNull();
    fireEvent.click(button("Tout effacer"));
    expect(ui.queryByRole("group", { name: "Tags sélectionnés" })).toBeNull();
    expect(panel.getAllByRole("button", { pressed: false }).map((node) => node.textContent)).toEqual([...seriesTags]);
  });
});
