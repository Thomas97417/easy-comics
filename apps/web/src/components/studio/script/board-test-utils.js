import { fireEvent, within } from "@testing-library/react/pure";

export async function openBoard({ button, ui }) {
  fireEvent.click(button("Trame"));
  const dialog = within(await ui.findByRole("dialog", { name: "Trame" }));
  return {
    dialog,
    click: name => fireEvent.click(dialog.getByRole("button", { name })),
    tab: name => fireEvent.click(dialog.getByRole("tab", { name })),
  };
}
