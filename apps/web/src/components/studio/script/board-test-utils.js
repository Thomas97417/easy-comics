import { fireEvent, within } from "@testing-library/react/pure";
import { openView } from "../views/view-test-utils";

export async function openBoard({ ui }) {
  await openView(ui, "Trame");
  const dialog = within(await ui.findByRole("dialog", { name: "Trame" }));
  return {
    dialog,
    click: name => fireEvent.click(dialog.getByRole("button", { name })),
    tab: name => fireEvent.click(dialog.getByRole("tab", { name })),
  };
}
