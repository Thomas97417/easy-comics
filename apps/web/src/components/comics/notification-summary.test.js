import { expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NotificationSummary } from "./notification-summary";

const examples = [
  { kind: "agent", status: "approval" },
  { kind: "agent", status: "ready" },
  { kind: "publication", creatorName: "Lucie" },
  { kind: "publication", creatorName: "Lucie", updated: true },
];

function summary(item, compact, read) {
  const notification = { ...item, title: "Le phare", publishedAt: Date.UTC(2026, 11, 21), read };
  return JSDOM.fragment(renderToStaticMarkup(createElement(NotificationSummary, { notification, compact })));
}

test("chaque type de notification garde une icône distincte dans le menu et la liste après lecture", () => {
  const icons = examples.map((item) => {
    const menu = summary(item, true, false);
    const list = summary(item, false, true);
    const icon = menu.querySelector("svg");
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    expect(list.querySelector("svg").innerHTML).toBe(icon.innerHTML);
    expect(menu.textContent).toContain("(non lue)");
    expect(list.textContent).not.toContain("(non lue)");
    return icon.innerHTML;
  });
  expect(new Set(icons).size).toBe(examples.length);
});
