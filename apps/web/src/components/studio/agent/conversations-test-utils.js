import { expect, spyOn } from "bun:test";
import * as effects from "@base-ui/utils/useIsoLayoutEffect";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { Link, RouterContextProvider, createMemoryHistory, createRootRoute, createRoute, createRouter, useLocation } from "@tanstack/react-router";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { act, cleanup, fireEvent, render, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { createElement, useLayoutEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { SidebarProvider } from "@/components/ui/sidebar";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { newPage, newText } from "@/lib/comic/model";
import { changePlan } from "@/lib/comic/story/plan";
import { notificationLink } from "@/lib/comic/notifications";
import { AgentNotifications } from "./agent-notifications";
import { useAgentConversations } from "./use-agent-conversations";
import { ProjectTabContext } from "../projects/project-tab";
import { openView } from "../views/view-test-utils";

function mockConversations(draftKey, implicit, cards, series, supportsStoryPlan, supportsStoryEditing) {
  const listeners = new Set();
  const turns = new Map();
  const settingsByConversation = new Map();
  const disabledByConversation = new Map();
  const read = [];
  const memories = [];
  const sent = [];
  const mutations = [];
  let memory = [];
  let summaries = [{ title: "Conversation 1", working: false, implicit }];
  let recent = summaries;
  let archives = [];
  function update(conversationKey, update) {
    summaries = summaries.map((summary) => summary.conversationKey === conversationKey ? { ...summary, ...update } : summary);
  }
  function publish() {
    recent = summaries.filter((item) => item.archivedAt === undefined);
    archives = summaries.filter((item) => item.archivedAt !== undefined);
    listeners.forEach((listen) => listen());
  }
  const client = {
    setAuth: (_, reportAuthenticated) => reportAuthenticated(true),
    clearAuth: () => {},
    watchQuery: (query, { conversationKey, archived, seriesId }) => ({
      localQueryResult: () => {
        const turn = turns.get(conversationKey);
        switch (getFunctionName(query)) {
          case "comicSeries:getMine": return series ? { _id: series.id, title: series.title, chapterCount: 1, plotRevision: 0 } : null;
          case "comicSeries:previousEpisodes": return series && seriesId === series.id
            ? { series: series.title, episodes: [{ chapter: 1, title: "L’arrivée", description: "Le quai" }] } : null;
          case "auth:getCurrentUser": return { _id: "creator" };
          case "agent/keys:connection": return { connected: true };
          case "agent/studio:conversations": return archived ? archives : recent;
          case "agent/studio:recentCompletions": return {
            ownerId: "creator",
            items: recent.flatMap(({ conversationKey, title, completion }) => completion && completion.status !== "paused" ? [{
              ...completion, draftKey, conversationKey, title,
            }] : []),
          };
          case "agent/studio:get": return {
            supportsStoryEditing, supportsChapterTargets: supportsStoryEditing, supportsStoryPlan, supportsStoryPlanSettings: supportsStoryPlan, supportsChapterMemory: supportsStoryPlan,
            series: seriesId === series?.id ? series : undefined,
            archived: archives.some((item) => item.conversationKey === conversationKey),
            settings: settingsByConversation.get(conversationKey) ?? defaultOptions,
            cards: cards.map((card) => ({ ...card, enabled: !disabledByConversation.get(conversationKey)?.has(card._id) })),
            memory, active: turn?.status === "planning" ? turn._id : undefined,
          };
          case "agent/studio:messages": return { page: turn ? [turn] : [], isDone: true, continueCursor: "" };
        }
      },
      onUpdate: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    }),
    mutation: async (mutation, args) => {
      const { conversationKey, requestId, text, completionId, narrative, summary, settings, title, initialSettings, context, archived } = args;
      mutations.push(getFunctionName(mutation));
      if (series && /:(saveCard|setCardEnabled|removeCard|send)$/.test(getFunctionName(mutation)))
        expect(args.seriesId).toBe(series.id);
      switch (getFunctionName(mutation)) {
        case "agent/storyReview:decide": {
          for (const [key, turn] of turns) {
            if (turn._id !== args.id) continue;
            const scopes = Array.isArray(args.scope) ? args.scope : [args.scope];
            const storyProposals = turn.storyProposals.map(group => scopes.includes(group.proposal.scope)
              ? { ...group, outcome: args.apply ? "applied" : "dismissed" } : group);
            turns.set(key, { ...turn, storyProposals });
          }
          break;
        }
        case "agent/studio:saveCard": {
          const { id, kind, name, description, image } = args;
          if (kind === "story" && series)
            expect(args.previousText).toBe(cards.find(card => card._id === id)?.description ?? "");
          const card = { _id: id ?? crypto.randomUUID(), kind, name, description, image };
          cards = id ? cards.map((item) => item._id === id ? card : item) : [...cards, card];
          break;
        }
        case "agent/studio:setCardEnabled": {
          const disabled = disabledByConversation.get(conversationKey) ?? new Set();
          if (args.enabled) disabled.delete(args.id);
          else disabled.add(args.id);
          disabledByConversation.set(conversationKey, disabled);
          break;
        }
        case "agent/studio:removeCard":
          cards = cards.filter((item) => item._id !== args.id);
          break;
        case "agent/studio:configure":
          settingsByConversation.set(conversationKey, settings);
          break;
        case "agent/memory:correct":
          memory = [{ ...memory[0], summary, corrected: true }];
          break;
        case "agent/studio:renameConversation":
          update(conversationKey, { title });
          break;
        case "agent/studio:setConversationArchived":
          update(conversationKey, { archivedAt: archived ? Date.now() : undefined, lastSelected: false });
          break;
        case "agent/studio:selectConversation":
          summaries = summaries.map((item) => ({ ...item, lastSelected: item.conversationKey === conversationKey }));
          break;
        case "agent/turns:send": {
          sent.push(args);
          if (initialSettings) {
            summaries = [...summaries, { conversationKey, pageId: null }];
            settingsByConversation.set(conversationKey, initialSettings);
            disabledByConversation.set(conversationKey, new Set(args.initialDisabledCardIds));
          }
          memories.push(narrative);
          turns.set(conversationKey, {
            _id: crypto.randomUUID(), requestId, text, status: "planning", settings: settingsByConversation.get(conversationKey) ?? defaultOptions,
            attachments: [], outputs: [], spent: 0, costKnown: true,
          });
          const item = summaries.find((summary) => summary.conversationKey === conversationKey);
          update(conversationKey, { title: text, working: true, pageId: item.pageId === null ? null : JSON.parse(context).active });
          break;
        }
        case "agent/studio:markCompletionRead": {
          const { completion } = summaries.find((summary) => summary.conversationKey === conversationKey);
          expect(completion.id).toBe(completionId);
          read.push(conversationKey);
          update(conversationKey, { completion: { ...completion, unread: false } });
          break;
        }
      }
      publish();
      if (getFunctionName(mutation) === "agent/turns:send") return turns.get(conversationKey)._id;
    },
  };
  return {
    client,
    sent,
    memories,
    mutations,
    read,
    keys: () => summaries.filter((item) => !item.implicit).map(({ conversationKey }) => conversationKey),
    setCards(next) {
      cards = next;
      publish();
    },
    setPending(conversationKey, pendingStatus) {
      update(conversationKey, {
        pendingStatus,
        completion: pendingStatus && { id: crypto.randomUUID(), status: pendingStatus, unread: true },
      });
      publish();
    },
    progress(conversationKey, partial, planningUsage) {
      turns.set(conversationKey, { ...turns.get(conversationKey), partial, planningUsage });
      publish();
    },
    finish(conversationKey, message, extra = {}) {
      const turn = turns.get(conversationKey);
      if (!memory.length && memories.at(-1)?.length) memory = [{ ...memories.at(-1)[0], summary: "Au port" }];
      turns.set(conversationKey, { ...turn, status: "answered", partial: undefined, planningUsage: undefined, plan: JSON.stringify({ message, commands: [] }), ...extra });
      update(conversationKey, { working: false, completion: { id: turn._id, status: "answered", unread: true } });
      publish();
    },
  };
}

export async function withStudio(run, { implicit = false, cards = [], series, scenario, supportsStoryPlan = true,
  supportsStoryEditing = false, otherPages = [], tab } = {}) {
  const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
  const previousEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  const { AgentView } = await import("./agent-view");
  const { StudioHeader } = await import("../studio-header");
  const { useStudioViews } = await import("../views/use-studio-views");
  const { StoryStudio, useStoryStudio } = await import("../script/story-studio");
  const { ScriptEditor } = await import("../script/script-editor");
  const { StudioAgentProvider } = await import("./studio-agent");
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier", pretendToBeVisual: true,
  });
  // React DOM is imported before JSDOM and uses its change-event fallback.
  dom.window.HTMLElement.prototype.attachEvent = () => {};
  dom.window.HTMLElement.prototype.detachEvent = () => {};
  dom.window.PointerEvent ??= dom.window.MouseEvent;
  dom.window.HTMLCanvasElement.prototype.getContext = () => null;
  Object.defineProperty(dom.window.document, "fonts", { value: { load: async () => [] } });
  const globals = {
    ...(tab && { indexedDB: new IDBFactory(), IDBKeyRange }),
    window: dom.window, document: dom.window.document, Element: dom.window.Element, HTMLElement: dom.window.HTMLElement,
    FormData: dom.window.FormData,
    MutationObserver: dom.window.MutationObserver, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    Node: dom.window.Node, getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
  };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  // Base UI is loaded before JSDOM and otherwise skips mounting the dialog portal.
  const layoutEffect = spyOn(effects, "useIsoLayoutEffect").mockImplementation(useLayoutEffect);
  const notifications = spyOn(toast, "add").mockImplementation(() => "toast");
  const draftKey = crypto.randomUUID();
  const agent = mockConversations(draftKey, implicit, cards, series, supportsStoryPlan, supportsStoryEditing);
  const page = newPage("Page 1");
  page.layers.push({ ...newText(page, "bubble"), text: "Direction le port !" });
  const editor = {
    ready: true, draftKey, selectedEntries: [], selectedEntryIds: new Set(), selectedLayers: [],
    isPageProtected: () => false, protectedIdsFor: () => new Set(),
    page, comic: { title: "Test", scenario, targetSeries: series?.id, pages: [page, ...otherPages] },
    change: update => { editor.comic = update(editor.comic); },
    updatePlan: (scope, update) => { editor.comic = changePlan(editor.comic, scope, update); },
  };
  const root = createRootRoute();
  const routeTree = root.addChildren(["/atelier", "/decouvrir"].map((path) => createRoute({
    path,
    getParentRoute: () => root,
  })));
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ["/atelier"] }) });
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };

  function Sidebar({ conversation }) {
    const views = useStudioViews({ draftKey, conversation });
    const agentConversations = useAgentConversations({
      draftKey, ready: true, visible: views.showing("chat"), focus: conversation,
      onOpen: () => views.reveal("chat"),
    });
    const [opened, setOpened] = useState(false);
    const story = useStoryStudio(editor, opened, () => setOpened(true), () => views.reveal("chat"));
    return createElement(StudioAgentProvider, null, createElement(StoryStudio, { value: story },
      createElement(StudioHeader, { views, editor, selection: agentConversations, onStart: () => {
        agentConversations.start();
        views.reveal("chat");
      } }),
      createElement(AgentView, { editor, selection: agentConversations, closePanel: () => views.inspectCanvas() }),
      opened && createElement(ScriptEditor, { editor, save: {}, onClose: () => setOpened(false) }),
    ));
  }

  function CurrentPage() {
    const { pathname, search } = useLocation();
    if (pathname === "/decouvrir") {
      const link = notificationLink({ kind: "agent", draftKey });
      return createElement("section", null,
        createElement("h1", null, "Découvrir"),
        createElement(Link, link, "Découpage à valider"),
      );
    }
    const conversation = search.conversation === mainConversation ? null : search.conversation;
    return tab ? createElement(SidebarProvider, null, createElement(ProjectTabContext, { value: tab }, createElement(Sidebar, { conversation })))
      : createElement(Sidebar, { conversation });
  }

  try {
    await router.load();
    const ui = render(createElement(RouterContextProvider, { router },
      createElement(ConvexProviderWithAuth, { client: agent.client, useAuth: () => auth },
        createElement(AgentNotifications, null, createElement(CurrentPage)),
      ),
    ));
    const field = () => ui.getByRole("textbox", { name: "Message à l’agent" });
    const picker = () => ui.getByRole("button", { name: /Changer de conversation/ });
    const modes = () => within(ui.getByRole("group", { name: "Vues du projet" }));
    const agents = () => modes().getByRole("button", { name: /^Agent IA/ });
    const canvas = () => modes().getByRole("button", { name: "Planches" });
    async function menu() {
      fireEvent.click(picker());
      return within(await ui.findByRole("dialog", { name: /Conversations récentes/ }));
    }
    async function choose(name) {
      const list = await menu();
      await act(async () => fireEvent.click(list.getByRole("button", { name })));
    }
    async function openDraft() {
      const count = agent.mutations.length;
      await act(async () => fireEvent.click(ui.getByRole("button", { name: "Nouvelle conversation" })));
      expect(ui.queryByRole("dialog")).toBeNull();
      expect(agent.mutations).toHaveLength(count);
      expect(picker().textContent).toMatch(/Nouvelle conversation.*Tout le projet/);
    }
    function typeMessage(text) {
      const input = field();
      fireEvent.focusIn(input);
      fireEvent.change(input, { target: { value: text } });
      fireEvent.keyUp(input, { key: "End" });
    }
    async function send(text) {
      typeMessage(text);
      expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
      await act(async () => fireEvent.keyDown(field(), { key: "Enter" }));
    }
    async function reopen() {
      await act(async () => router.navigate({ to: "/decouvrir" }));
      await act(async () => router.navigate({ to: "/atelier" }));
      fireEvent.click(agents());
      return within(await ui.findByRole("article", { name: "Réponse de l’agent" }));
    }

    await openView(ui, "Agent IA");
    fireEvent.click(canvas());
    await run({ agent, agents, canvas, ui, field, picker, menu, choose, openDraft, typeMessage, send, reopen,
      editor, page, notifications, router, draftKey });
  } finally {
    await act(async () => cleanup());
    if (tab) await new Promise(resolve => { indexedDB.deleteDatabase("easy-comics").onsuccess = resolve; });
    layoutEffect.mockRestore();
    notifications.mockRestore();
    dom.window.close();
    Object.assign(globalThis, previous);
    for (const [key, value] of Object.entries(previousEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}
