import { expect, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { getFunctionName } from "convex/server";
import { mount, project, queryResult, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

async function mountNotifications(items, turn) {
  const conversations = queryResult(items);
  const queries = {
    "auth:getCurrentUser": queryResult({ _id: project.ownerId }),
    "agent/keys:connection": queryResult({ connected: true }),
    "agent/studio:conversations": conversations,
    "agent/studio:get": queryResult({ settings: defaultOptions, cards: [], active: turn?._id }),
    "agent/studio:messages": queryResult({ page: turn ? [turn] : [], isDone: true, continueCursor: "" }),
  };
  const reads = [];
  const mutation = async (name, args, options) => {
    if (getFunctionName(name) !== "agent/studio:markCompletionRead") return;
    reads.push([args.conversationKey, args.completionId]);
    // Vérifier la disparition immédiate avant toute confirmation du serveur.
    options.optimisticUpdate({
      getQuery: conversations.localQueryResult,
      setQuery: (_, __, items) => conversations.resolve(items),
    }, args);
  };
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries, mutation });
  const sidebar = within(ui.getByRole("complementary", { name: "Navigation de l’atelier" }));
  return { ui, button, sidebar, conversations, reads };
}

test("la pastille d’erreur attend un clic dans le fil, sur le fond ou sur un élément", async () => {
  const conversationKey = crypto.randomUUID();
  const failed = {
    title: "Le phare", conversationKey, pendingStatus: "failed",
    completion: { id: "turn:1", status: "failed", unread: true },
  };
  const { ui, button, sidebar, conversations, reads } = await mountNotifications([{ title: "Le départ" }, failed], {
    _id: "turn", requestId: "request", status: "failed", settings: defaultOptions, text: "Dessine le phare",
    attachments: [], outputs: [], spent: 0, costKnown: true, error: "Réponse incomplète.",
  });
  const unread = () => sidebar.getByRole("button", { name: /Le phare.*Erreur.*Non lu/ });
  fireEvent.click(unread());
  const error = await ui.findByText("Réponse incomplète.");
  expect(reads).toEqual([]);
  expect(unread().querySelector(".rounded-full")).toBeTruthy();
  fireEvent.click(button("Planches"));
  fireEvent.click(unread());
  expect(reads).toEqual([]);

  const background = ui.getByRole("list", { name: "Conversation avec l’agent" }).closest(".studio-scroll-area");
  fireEvent.click(background);
  expect(reads).toEqual([[conversationKey, "turn:1"]]);
  expect(sidebar.getByRole("button", { name: "Le phare" }).querySelector(".rounded-full")).toBeNull();
  expect(button("Réessayer")).toBeTruthy();
  fireEvent.click(error);
  expect(reads).toHaveLength(1);

  const retry = { ...failed, completion: { ...failed.completion, id: "turn:2" } };
  act(() => conversations.resolve([{ title: "Le départ" }, retry]));
  expect(unread().querySelector(".rounded-full")).toBeTruthy();
  fireEvent.click(error);
  expect(reads).toEqual([[conversationKey, "turn:1"], [conversationKey, "turn:2"]]);
  fireEvent.click(button("Planches"));
  expect(button("Agent IA")).toBeTruthy();
  expect(sidebar.getByRole("button", { name: "Le phare" }).querySelector(".rounded-full")).toBeNull();
});

test("chaque clic ne retire que la pastille du fil ouvert et préserve les décisions en attente", async () => {
  const cases = [
    ["approval", "Le quai", "À valider", "Découpage à valider"],
    ["ready", "Le port", "À appliquer", "Proposition à appliquer"],
    ["paused", "La bouée", "En pause", "Préparation en pause"],
    ["answered", "Le phare", "Terminé", "Nouveau résultat"],
  ];
  const items = cases.map(([status, title], index) => ({
    title, conversationKey: index ? crypto.randomUUID() : undefined,
    pendingStatus: status === "answered" ? undefined : status,
    proposal: status === "ready" ? { id: "proposal", createdAt: 1, pageIds: ["p1"], newPages: [] } : undefined,
    completion: { id: "turn" + index, status, unread: true },
  }));
  const { ui, button, sidebar, reads } = await mountNotifications(items);
  for (const [index, [status, title, label, notification]] of cases.entries()) {
    const unread = () => sidebar.getByRole("button", { name: new RegExp(title + ".*" + label + ".*Non lu") });
    fireEvent.click(unread());
    const field = await ui.findByRole("textbox", { name: "Message à l’agent" });
    expect(unread().querySelector(".rounded-full")).toBeTruthy();
    expect(button("Agent IA " + notification)).toBeTruthy();
    expect(reads).toHaveLength(index);
    fireEvent.click(field);
    expect(reads[index]).toEqual([items[index].conversationKey, items[index].completion.id]);
    expect(sidebar.getByRole("button", { name: title }).querySelector(".rounded-full")).toBeNull();
    if (status !== "answered") {
      fireEvent.click(button(/Changer de conversation/));
      const menu = within(await ui.findByRole("dialog", { name: /Conversations récentes/ }));
      const row = menu.getByRole("button", { name: new RegExp(title + ".*" + label) });
      expect(row.querySelector(".rounded-full")).toBeNull();
      fireEvent.click(row);
    }
  }
  expect(button("Agent IA").querySelector(".rounded-full")).toBeNull();
});
