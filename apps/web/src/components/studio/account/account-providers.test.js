import { expect, mock, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { delayedPage, mount, project, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openView } from "../views/view-test-utils";

setupProjectTabs();

const query = value => ({ localQueryResult: () => value, onUpdate: () => () => {} });

async function setup(active) {
  window.matchMedia = media => ({ matches: media === "(min-width: 1024px)", addEventListener() {}, removeEventListener() {} });
  const subscription = {
    tier: "pro", remaining: 64, usage: { chat: 8, images: 28 },
    resetsAt: Date.now() + 86400000, expiresAt: Date.now() + 172800000,
    chatAvailable: { "trame/flash-lite": true }, imageRates: { "trame/seedream": 10 },
  };
  const action = mock().mockResolvedValue({ remaining: 12.35 });
  const messages = delayedPage();
  messages.resolve(active ? [active] : []);
  const { ui, button } = await mount(project, "/atelier", "L’orage", {
    queries: {
      "auth:getCurrentUser": query({ _id: "creator", name: "Camille" }),
      "agent/keys:connection": query({ connected: true, gemini: true, openai: true, billing: { subscription } }),
      "agent/studio:conversations": query([
        { title: "Le phare", providers: { chat: "trame", images: "trame" } },
        { title: "La forêt", conversationKey: crypto.randomUUID(), providers: { chat: "openrouter", images: "openrouter" } },
      ]),
      "agent/studio:get": query({ settings: defaultOptionsByProvider.trame, cards: [], memory: [], active: active?._id }),
      "agent/studio:messages": messages,
    },
    action, mutation: async () => {},
  });
  const account = await ui.findByRole("button", { name: /Camille/ });
  function indicators(trame, router) {
    expect(!!account.querySelector("circle[pathLength]")).toBe(trame);
    expect(!!within(account).queryByText("12,35 $")).toBe(router);
  }
  indicators(true, false);
  await openView(ui, "Agent IA");
  return { ui, button, account, indicators, action, messages };
}

async function openDraftModels(ui) {
  fireEvent.click(await ui.findByRole("button", { name: "Nouvelle conversation" }));
  fireEvent.mouseDown(await ui.findByRole("button", { name: "Modèles et réglages" }), { button: 0 });
  const menu = within(await ui.findByRole("menu"));
  const section = name => fireEvent.click(menu.getByRole("menuitem", { name }));
  const choose = name => fireEvent.click(menu.getByRole("menuitemradio", { name }));
  return { section, choose };
}

test("les logos suivent les clés utilisées, dans l’ordre assistant puis images et sans doublon", async () => {
  const { ui, account, indicators } = await setup();
  const logos = () => within(account).queryAllByRole("img").map(image => image.alt);
  expect(logos()).toEqual([]);
  const { section, choose } = await openDraftModels(ui);
  section(/^Conversation/);
  choose(/Gemini 3.8 Flash Google Gemini/);
  indicators(true, false);
  expect(logos()).toEqual([]);
  section(/^Illustration/);
  choose(/Nano Banana 2.1 Google Gemini/);
  indicators(false, false);
  expect(logos()).toEqual(["Google Gemini"]);
  expect(account.querySelector("svg")).toBeNull();
  choose(/GPT Image 2.6 Flare OpenAI/);
  expect(logos()).toEqual(["Google Gemini", "OpenAI"]);
  section(/^Conversation/);
  choose(/Sol OpenAI/);
  expect(logos()).toEqual(["OpenAI"]);
  section(/^Illustration/);
  choose(/Nano Banana 2.1 Google Gemini/);
  expect(logos()).toEqual(["OpenAI", "Google Gemini"]);
  choose(/Nano Banana 2.1 OpenRouter/);
  indicators(false, true);
  expect(logos()).toEqual([]);
});

test("les indicateurs suivent les modèles du brouillon et la conversation sélectionnée", async () => {
  const { ui, button, indicators, action } = await setup();
  const { section, choose } = await openDraftModels(ui);
  section(/^Illustration/);
  choose(/Nano Banana 2.1 OpenRouter/);
  indicators(true, true);
  section(/^Conversation/);
  choose(/Claude Haiku 5.5 OpenRouter/);
  indicators(false, true);
  section(/^Illustration/);
  choose(/Seedream 5.0 Flash Trame/);
  indicators(true, true);
  fireEvent.keyDown(ui.getByRole("menu"), { key: "Escape" });

  async function changeConversation(name) {
    fireEvent.click(button(/Changer de conversation/));
    const list = within(await ui.findByRole("dialog", { name: /Conversations récentes/ }));
    fireEvent.click(list.getByRole("button", { name }));
  }
  await changeConversation(/^La forêt/);
  indicators(false, true);
  await changeConversation(/^Le phare/);
  indicators(true, false);
  expect(action).toHaveBeenCalledTimes(1);
});

test("un choix ponctuel pour le découpage ou la reprise ne change pas les réglages de la conversation", async () => {
  const turn = {
    _id: "turn", requestId: "request", status: "approval", scope: { active: "page", selection: [] },
    settings: defaultOptionsByProvider.trame, text: "Dessine une forêt", attachments: [], outputs: [],
    spent: 0, costKnown: true,
    plan: JSON.stringify({ message: "La forêt", commands: [{
      tool: "generateImage", pageId: "page", id: "tree", prompt: "Un arbre", bounds: { x: 0, y: 0, width: 300, height: 300 },
    }] }),
  };
  const { ui, indicators, messages } = await setup(turn);
  async function choose(current, next) {
    fireEvent.mouseDown(await ui.findByRole("button", { name: current }), { button: 0 });
    fireEvent.click(await ui.findByRole("menuitemradio", { name: next }));
  }
  await choose(/Seedream 5.0 Flash via Trame/, /Nano Banana 2.1 OpenRouter/);
  indicators(true, true);
  const settings = { ...turn.settings, imageModel: "google/gemini-nano-banana-2.1" };
  await act(async () => messages.resolve([{ ...turn, status: "drawing", settings }]));
  indicators(true, true);
  await act(async () => messages.resolve([{ ...turn, status: "failed", settings, error: "Interruption" }]));
  await choose(/Nano Banana 2.1 via OpenRouter/, /Seedream 5.0 Flash Trame/);
  indicators(true, false);
  await act(async () => messages.resolve([{ ...turn, status: "drawing", settings }]));
  indicators(true, true);
  await act(async () => messages.resolve([]));
  indicators(true, false);
});
