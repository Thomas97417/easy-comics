import { expect, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { getFunctionName } from "convex/server";
import { mount, project, queryResult, setupProjectTabs } from "./project-tabs-test-utils";

setupProjectTabs();

test("la pastille d’erreur attend un clic dans le fil, sur le fond ou sur un élément", async () => {
  const conversationKey = crypto.randomUUID();
  const failed = {
    title: "Le phare", conversationKey, pendingStatus: "failed",
    completion: { id: "turn:1", status: "failed", unread: true },
  };
  const conversations = queryResult([{ title: "Le départ" }, failed]);
  const turn = {
    _id: "turn", requestId: "request", status: "failed", settings: defaultOptions, text: "Dessine le phare",
    attachments: [], outputs: [], spent: 0, costKnown: true, error: "Réponse incomplète.",
  };
  const queries = {
    "auth:getCurrentUser": queryResult({ _id: project.ownerId }),
    "agent/keys:connection": queryResult({ connected: true }),
    "agent/studio:conversations": conversations,
    "agent/studio:get": queryResult({ settings: defaultOptions, cards: [], active: turn._id }),
    "agent/studio:messages": queryResult({ page: [turn], isDone: true, continueCursor: "" }),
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
