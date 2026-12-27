import { expect, spyOn, test } from "bun:test";
import { ConvexProviderWithAuth } from "convex/react";
import { getFunctionName } from "convex/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  RouterContextProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { getProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";
import { defaultOptionsByProvider } from "@my-better-t-app/backend/agent/models";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { newPage } from "@/lib/comic/model";
import { organizeStoryboard } from "@/lib/comic/agent/storyboard";

const env = {
  VITE_CONVEX_URL: "http://localhost:3210",
  VITE_CONVEX_SITE_URL: "http://localhost:3211",
};
const previous = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { StudioAgentProvider } = await import("./studio-agent");
const { default: AgentPanel } = await import("./panel");
const { StoryboardSteps } = await import("./storyboard-steps");
const { StoryboardPageView } = await import("./storyboard-page");
const { useStoryboardDraft, draftForTurn } = await import("./use-storyboard-draft");
const { Composer } = await import("./composer");
const { AgentAccess } = await import("@/components/settings/agent-access");
const agentFiles = await import("@/lib/comic/agent/files");
const { AgentImageProvider } = await import("./image-session");
for (const [key, value] of Object.entries(previous)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function previewText(scope, suffix) {
  return scope.getByText(suffix).parentElement.textContent;
}

function withImages(client, children) {
  return createElement(QueryClientProvider, { client },
    createElement(AgentImageProvider, { owner: "alice", sessionId: "session" }, children));
}

function installDom(window) {
  window.PointerEvent ??= window.MouseEvent;
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  const previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  return () => {
    window.close();
    Object.assign(globalThis, previous);
  };
}

test("le téléchargement d’une case suit le fichier généré même si les images sont proposées dans le désordre", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const restore = installDom(window);
  const fetchImage = spyOn(agentFiles, "fetchImage").mockResolvedValue(new Blob(["image"], { type: "image/png" }));
  const names = [];
  window.HTMLAnchorElement.prototype.click = function () { names.push(this.download); };
  try {
    const [page] = organizeStoryboard([
      { tool: "createLayout", pageId: "p", layout: "split", frames: [{ id: "a" }, { id: "b" }] },
      { tool: "generateImage", pageId: "p", id: "b", prompt: "Le quai" },
      { tool: "generateImage", pageId: "p", id: "a", prompt: "Le train" },
    ], []);
    const props = { pageName: page.name, section: "Case 1", steps: page.sections[0].steps, draftKey: "test" };
    const client = new QueryClient();
    const view = (outputs) => withImages(client, createElement(StoryboardSteps, { ...props, outputs }));
    const ui = render(view(["quai"]));
    expect(ui.getByText("Le train")).toBeTruthy();
    expect(ui.queryByRole("button")).toBeNull();
    ui.rerender(view(["quai", "train"]));
    await waitFor(() => expect(ui.getByRole("button", { name: /Agrandir/ }).querySelector("img")?.src).toStartWith("blob:"));
    await act(async () => fireEvent.click(ui.getByRole("button", { name: "Télécharger l’illustration 2" })));
    expect(fetchImage).toHaveBeenCalledTimes(1);
    expect(fetchImage).toHaveBeenCalledWith("test", "train", expect.any(AbortSignal));
    client.clear();
    expect(names).toEqual(["Illustration 2.png"]);
  } finally {
    cleanup();
    fetchImage.mockRestore();
    restore();
  }
});

test("une retouche seule conserve le numéro de case et son dialogue sans vue d’ensemble", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const restore = installDom(window);
  const client = new QueryClient();
  client.setQueryData(["agent-image", "alice", "session", "sample", "edited"], new Blob(["image"], { type: "image/png" }));
  const [page] = organizeStoryboard([
    { tool: "editImage", pageId: "p3", id: "img", prompt: "Les portes blindées" },
    { tool: "updateLayer", pageId: "p3", id: "speech", patch: { text: "Mais à quel prix ?" } },
  ], [], {
    id: "p3", name: "Page 3", width: 1000, height: 1400,
    layers: [
      { id: "img", name: "Case 3", kind: "image", bounds: { x: 50, y: 980, width: 900, height: 350 } },
      { id: "speech", name: "Bulle", kind: "bubble", bounds: { x: 90, y: 1020, width: 280, height: 100 } },
    ],
  });
  function Review() {
    const draft = useStoryboardDraft(undefined, false);
    return createElement(StoryboardPageView, {
      page, draftKey: "sample", outputs: ["edited"], draft: draftForTurn(draft, { _id: "history" }),
    });
  }
  try {
    const ui = render(withImages(client, createElement(Review)));
    expect(ui.queryByRole("button", { name: "Aller à la case 3" })).toBeNull();
    expect(ui.queryByText("Éléments de la planche")).toBeNull();
    const section = within(ui.getByRole("region", { name: "Case 3" }));
    const preview = section.getByRole("button", { name: /Agrandir/ });
    await waitFor(() => expect(preview.querySelector("img")?.src).toStartWith("blob:"));
    expect(section.getByText("Les portes blindées")).toBeTruthy();
    expect(section.getByText("Mais à quel prix ?")).toBeTruthy();
    expect(ui.getByRole("button", { name: /Annoter/ })).toBeTruthy();
    expect(section.getByRole("button", { name: "Télécharger l’illustration 1" })).toBeTruthy();
  } finally {
    cleanup();
    client.clear();
    restore();
  }
});

test("les annotations seules activent l’envoi et restent liées à leur version du découpage", async () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const restore = installDom(window);
  const page = newPage("Page 5");
  const editor = { page, comic: { pages: [page] }, selectedEntries: [], selectedLayers: [] };
  const target = { sourceTurnId: "original", pageId: page.id, label: "Page 5 · Case 1 · Bulle 2", commandIndex: 6 };
  const sent = [];
  let draft;
  function Review({ id }) {
    draft = useStoryboardDraft({ _id: id, status: "approval" }, false);
    return createElement(Composer, {
      editor, draft, active: true, chatProvider: "openrouter",
      dictation: { provider: "openrouter", visible: true }, connected: true,
      submit: async (text) => {
        sent.push({ text, notes: draft.notes, edits: draft.edits });
        return false;
      },
    });
  }
  try {
    const ui = render(createElement(Review, { id: "original" }));
    const send = () => ui.getByRole("button", { name: "Envoyer" });
    expect(send().disabled).toBe(true);
    act(() => draft.annotate(target, "Premier avis"));
    act(() => draft.annotate(target, "  Écourte la réplique. "));
    expect(ui.queryByText("Premier avis")).toBeNull();
    expect(ui.getByText("Écourte la réplique.")).toBeTruthy();
    const sheet = { id: page.id, nameIndex: 0, name: "Page 5" };
    act(() => draft.rename(sheet, "Le conduit"));
    expect(draft.notes[0].label).toBe("Le conduit · Case 1 · Bulle 2");
    act(() => draft.rename(sheet, "Page 5"));
    fireEvent.click(ui.getByRole("button", { name: "Voir dans le découpage · " + target.label }));
    expect(draft.focus).toMatchObject(target);
    act(() => draft.edit(1, ""));
    expect(send().disabled).toBe(true);
    act(() => draft.edit(1, "Nuit noire"));
    expect(sent).toHaveLength(0);
    await act(async () => fireEvent.click(send()));
    expect(sent).toEqual([{
      text: "", notes: [{ ...target, text: "Écourte la réplique." }],
      edits: [{ index: 0, value: "Page 5" }, { index: 1, value: "Nuit noire" }],
    }]);
    fireEvent.click(ui.getByRole("button", { name: "Retirer l’annotation · " + target.label }));
    expect(send().disabled).toBe(true);
    act(() => draft.annotate(target, "À conserver uniquement ici."));
    ui.rerender(createElement(Review, { id: "revision" }));
    expect(draft).toMatchObject({ notes: [], edits: [] });
    expect(draft.focus).toBeUndefined();
    expect(send().disabled).toBe(true);
  } finally {
    cleanup();
    restore();
  }
});

test("les découpages illustrés gardent leurs boutons et leurs annotations propres après application", () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const restore = installDom(window);
  const ready = { _id: "preview", status: "ready" };
  const applied = { _id: "previous", status: "applied" };
  const [page] = organizeStoryboard([
    { tool: "generateImage", pageId: "p2", id: "c1", prompt: "Un terminal",
      continuity: { characters: [{ name: "Alix", appearance: "Lunettes noires" }], location: { name: "Labo" },
        references: [{ number: 2, role: "Couleurs du terminal" }], pages: [1] } },
  ], []);
  const label = "Page 2 · Case 1 · Illustration";
  const client = new QueryClient();
  page.name = "Page 2";
  const target = { commandIndex: 0, pageId: page.id, label };
  let draft;
  function Review({ active, turn }) {
    draft = useStoryboardDraft(active, false);
    return createElement(QueryClientProvider, { client }, createElement(StoryboardPageView, {
      draft: draftForTurn(draft, turn), page, draftKey: "test", outputs: ["file"],
    }));
  }
  try {
    const ui = render(createElement(Review, { active: ready, turn: ready }));
    fireEvent.click(ui.getByText("Prompt et repères de continuité"));
    expect(ui.getByText("Alix · Lunettes noires")).toBeTruthy();
    expect(ui.getByText("Décor · Labo")).toBeTruthy();
    expect(ui.getByText("Référence 2 · Couleurs du terminal")).toBeTruthy();
    expect(ui.getByText("Mémoire narrative · p. 1")).toBeTruthy();
    expect(ui.getByRole("button", { name: "Télécharger l’illustration 1" })).toBeTruthy();
    expect(ui.getByRole("button", { name: /Annoter/ })).toBeTruthy();
    expect(draft.revisionOf).toBeUndefined();
    act(() => draft.annotate({ ...target, sourceTurnId: ready._id }, "Plus de contraste"));
    expect(draft.revisionOf).toBe(ready._id);
    expect(ui.getByText("Plus de contraste")).toBeTruthy();
    ui.rerender(createElement(Review, { turn: applied }));
    expect(draft.revisionOf).toBeUndefined();
    expect(ui.queryByText("Plus de contraste")).toBeNull();
    expect(ui.getByRole("button", { name: /Annoter/ })).toBeTruthy();
    act(() => draft.annotate({ ...target, sourceTurnId: applied._id }, "Une lumière rouge"));
    expect(draft.notes).toHaveLength(2);
    expect(ui.getByText("Une lumière rouge")).toBeTruthy();
    act(() => draft.locate(draft.notes[1]));
    expect(draftForTurn(draft, ready).focus).toBeUndefined();
    expect(draftForTurn(draft, applied).focus).toEqual(draft.notes[1]);
    ui.rerender(createElement(Review, { active: { _id: "next", status: "approval" }, turn: applied }));
    expect(draft.revisionOf).toBeUndefined();
    expect(draft.notes).toHaveLength(2);
    act(() => draft.clear());
    expect(draft.notes).toHaveLength(0);
  } finally {
    client.clear();
    cleanup();
    restore();
  }
});

test("le champ de message suit la connexion à OpenRouter et l’état de la demande", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost:3001/atelier",
  });
  // React DOM is imported before JSDOM and uses its change-event fallback.
  dom.window.HTMLElement.prototype.attachEvent = () => {};
  dom.window.HTMLElement.prototype.detachEvent = () => {};
  function typeText(input, value) {
    fireEvent.focusIn(input);
    fireEvent.change(input, { target: { value } });
    fireEvent.keyUp(input, { key: "End" });
  }
  function pasteText(input, value) {
    fireEvent.focusIn(input);
    fireEvent.keyDown(input, { key: "v", ctrlKey: true });
    fireEvent.paste(input, { clipboardData: { getData: () => value } });
    fireEvent.change(input, { target: { value } });
    fireEvent.keyUp(input, { key: "v", ctrlKey: true });
  }
  const restore = installDom(dom.window);
  const fetchImage = spyOn(agentFiles, "fetchImage").mockImplementation(async (draftKey, file) =>
    new Blob([draftKey, file], { type: "image/jpeg" }),
  );
  const drawingBlob = spyOn(agentFiles, "drawingBlob").mockImplementation(async () => new Blob(["illustration"]));
  const picture = spyOn(agentFiles, "pageReference").mockImplementation(async () => new Blob(["aperçu"]));
  const upload = spyOn(agentFiles, "uploadJpeg").mockImplementation(async () => "fichier-" + upload.mock.calls.length);
  const queryClient = new QueryClient();
  try {
    const root = createRootRoute();
    const routeTree = root.addChildren(
      ["/atelier", "/sign-in", "/settings"].map((path) =>
        createRoute({
          path,
          getParentRoute: () => root,
        }),
      ),
    );
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/atelier"] }),
    });
    const page = newPage("Page 1");
    const editor = {
      ready: true,
      draftKey: "draft",
      selectedEntries: [],
      selectedEntryIds: new Set(),
      selectedLayers: [],
      page,
      comic: { title: "Test", pages: [page] },
    };
    const responses = {
      "auth:getCurrentUser": { _id: "creator" },
      "agent/keys:connection": { connected: false },
      "agent/studio:get": { settings: defaultOptions, cards: [], memory: [] },
      "agent/studio:messages": { page: [], isDone: true, continueCursor: "" },
    };
    const listeners = new Set();
    const savedKeys = [];
    const finished = [];
    const planningActions = [];
    const retouches = [];
    const client = {
      setAuth: (_, reportAuthenticated) => reportAuthenticated(true),
      clearAuth: () => {},
      action: async (action, args) => {
        const name = getFunctionName(action);
        const { provider, apiKey } = args;
        if (name === "agent/providerKeys:save") savedKeys.push(args);
        else expect(name).toBe("agent/providerKeys:ensurePreview");
        const previousConnection = responses["agent/keys:connection"];
        responses["agent/keys:connection"] = {
          ...previousConnection,
          [provider]: true,
          keyPreviews: {
            ...previousConnection.keyPreviews,
            [provider]: getProviderKeyPreview(apiKey ?? "AQ.legacy-gemini-F9M4", provider),
          },
        };
        for (const listener of listeners) listener();
      },
      mutation: async (mutation, args) => {
        if (["agent/steps:pause", "agent/turns:resume", "agent/director:pause", "agent/director:resume"].includes(getFunctionName(mutation))) {
          planningActions.push([getFunctionName(mutation), args]);
          return;
        }
        if (getFunctionName(mutation) === "agent/director:resolveIssues") {
          retouches.push(args);
          return;
        }
        if (getFunctionName(mutation) === "agent/turns:finish") {
          finished.push(args);
          return;
        }
        expect(getFunctionName(mutation)).toBe("agent/studio:configure");
        responses["agent/studio:get"] = { ...responses["agent/studio:get"], settings: args.settings };
        for (const listener of listeners) listener();
      },
      watchQuery: (query) => ({
        localQueryResult: () => responses[getFunctionName(query)],
        onUpdate: (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
      }),
    };
    let isAuthenticated = false;
    const fetchAccessToken = async () => "test";
    const useAuth = () => ({ isAuthenticated, isLoading: false, fetchAccessToken });
    const renderView = (view) =>
      createElement(
        RouterContextProvider,
        { router },
        withImages(queryClient, createElement(ConvexProviderWithAuth, { client, useAuth }, view)),
      );
    const renderPanel = () => renderView(createElement(StudioAgentProvider, null, createElement(AgentPanel, {
      editor,
      visible: true,
      closePanel: () => {},
      conversations: [{ title: "Conversation 1", working: false }],
      select: () => {},
    })));
    const { getByRole, queryByRole, getByText, queryByText, rerender } = render(renderPanel());
    const message = { name: "Message à l’agent" };
    const connect = { name: "Connecter OpenRouter" };

    expect(getByRole("link", { name: "Se connecter à Trame" }).getAttribute("href")).toContain("/sign-in");
    expect(queryByRole("textbox", message)).toBeNull();

    isAuthenticated = true;
    rerender(renderPanel());
    expect(getByRole("button", connect)).toBeTruthy();
    const subscriptionLink = { name: "Voir les abonnements" };
    expect(queryByRole("link", subscriptionLink)).toBeNull();
    updateConversation(false, [], undefined, { billing: { enabled: true, subscription: null } });
    const offer = getByRole("link", subscriptionLink);
    expect(offer.getAttribute("href")).toBe("/settings?section=subscription");
    expect(getByRole("heading", { name: "Abonnement Trame" })).toBeTruthy();
    expect(queryByText("Sans clé API")).toBeNull();
    for (const name of ["Google Gemini", "OpenAI", connect.name]) {
      expect(offer.compareDocumentPosition(getByRole("button", { name })) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    const prepared = getByRole("textbox", message);
    dom.window.webkitSpeechRecognition = class {
      start() {
        this.onstart();
        this.onresult({ results: [[{ transcript: "Une" }]] });
        this.onresult({ results: [[{ transcript: "Une page" }], [{ transcript: "de nuit." }]] });
      }
      stop() { this.onend(); }
    };
    fireEvent.click(getByRole("button", { name: "Dicter le message" }));
    expect(prepared.value).toBe("");
    await act(async () => fireEvent.click(getByRole("button", { name: "Valider la dictée" })));
    expect(prepared.value).toBe("Une page de nuit.");
    expect(getByRole("button", { name: "Envoyer" }).disabled).toBe(true);
    expect(queryByRole("button", { name: "Modèles et réglages" })).toBeNull();
    expect(getByRole("button", { name: /^Références · Mémoire narrative/ }).getAttribute("aria-haspopup")).toBe("dialog");
    expect(prepared.value).toBe("Une page de nuit.");
    const configureKeys = getByRole("button", { name: "Google Gemini" });
    expect(getByRole("button", { name: "OpenAI" })).toBeTruthy();
    configureKeys.focus();
    fireEvent.click(configureKeys);
    const connectionView = within(getByRole("region", { name: "Connexions IA" }));
    const discovery = connectionView.getByRole("link", { name: "Abonnement Trame Découvrir Pro et Studio" });
    expect(discovery.getAttribute("href")).toBe("/settings?section=subscription");
    const providers = connectionView.getByRole("list", { name: "Fournisseurs avec clé API" });
    expect(discovery.compareDocumentPosition(providers) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const geminiForm = within(connectionView.getByRole("form", { name: "Google Gemini" }));
    const geminiKey = geminiForm.getByLabelText("Clé API Google Gemini");
    expect(geminiKey.type).toBe("password");
    for (const prefix of ["AQ.", "AIza"]) {
      pasteText(geminiKey, `${prefix}test-gemini-A9F2`);
      expect(geminiForm.getByRole("status").textContent).toBe(`Préfixe « ${prefix} », derniers caractères « A9F2 ».`);
    }
    expect(connectionView.getAllByRole("form")).toHaveLength(1);
    const openaiRow = connectionView.getByRole("button", { name: "OpenAI À connecter" });
    fireEvent.click(openaiRow);
    const openaiForm = connectionView.getByRole("form", { name: "OpenAI" });
    expect(within(openaiForm).getByLabelText("Clé API OpenAI").type).toBe("password");
    expect(connectionView.getAllByRole("form")).toHaveLength(1);
    fireEvent.click(openaiRow);
    expect(connectionView.queryAllByRole("form")).toHaveLength(0);
    expect(router.state.location.pathname).toBe("/atelier");
    fireEvent.keyDown(getByRole("heading", { name: "Connexions IA" }), { key: "Escape" });
    expect(queryByRole("region", { name: "Connexions IA" })).toBeNull();
    expect(dom.window.document.activeElement).toBe(configureKeys);

    function updateConversation(connected, page = [], active, direct = {}) {
      act(() => {
        responses["agent/keys:connection"] = { connected, ...direct };
        responses["agent/studio:get"] = { ...responses["agent/studio:get"], active };
        responses["agent/studio:messages"] = { ...responses["agent/studio:messages"], page };
        for (const listener of listeners) listener();
      });
    }

    updateConversation(true);
    expect(queryByRole("link", subscriptionLink)).toBeNull();
    expect(getByRole("textbox", message).value).toBe("Une page de nuit.");
    expect(getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
    typeText(prepared, "");
    expect(getByRole("textbox", message).disabled).toBe(false);
    expect(queryByRole("button", connect)).toBeNull();
    expect(queryByRole("button", { name: /Rôle de l’agent/ })).toBeNull();
    expect(getByRole("button", { name: "Écrire un dialogue" })).toBeTruthy();
    expect(getByRole("button", { name: "Générer une image" })).toBeTruthy();
    const composer = getByRole("form", { name: "Écrire à l’agent" });
    const attachments = getByRole("button", { name: "Ajouter une pièce jointe" });
    const mode = getByRole("button", { name: "Mode d’application · Aperçu" });
    const references = getByRole("button", { name: /^Références · Mémoire narrative activée · Aucune page à inclure/ });
    expect(within(references).getByText("0")).toBeTruthy();
    expect(references.textContent).not.toContain("Mémoire");
    const models = getByRole("button", { name: "Modèles et réglages" });
    for (const action of [attachments, models]) {
      expect(composer.contains(action)).toBe(true);
      expect(action.textContent).toBe("");
    }
    expect(models.getAttribute("aria-haspopup")).toBe("menu");
    expect(composer.contains(mode)).toBe(true);
    expect(mode.getAttribute("aria-haspopup")).toBe("menu");
    responses["agent/studio:get"].settings = { ...defaultOptions, direct: true };
    updateConversation(true);
    expect(getByRole("button", { name: "Mode d’application · Auto" })).toBe(mode);
    responses["agent/studio:get"].settings = defaultOptions;
    updateConversation(true);
    expect(mode.textContent).toBe("Aperçu");

    const focus = spyOn(getByRole("textbox", message), "focus").mockImplementation(() => {});
    fireEvent.click(getByRole("button", { name: "Créer une planche" }));
    focus.mockRestore();
    const draft = getByRole("textbox", message).value;
    expect(draft).toContain("Crée une planche");

    const sketch = new File(["croquis"], "croquis.png", { type: "image/png" });
    fireEvent.change(composer.querySelector('input[type="file"]'), { target: { files: [sketch] } });
    const draftAttachments = within(composer).getByRole("list", { name: "Pièces jointes" });
    expect(within(references).getByText("1")).toBeTruthy();
    expect(references.textContent).toContain("croquis.png");
    const previewSketch = within(draftAttachments).getByRole("button", { name: "Agrandir « croquis.png »" });
    expect(previewSketch.type).toBe("button");
    expect(previewSketch.querySelector("img")?.src).toStartWith("blob:");
    expect(fetchImage).not.toHaveBeenCalled();
    fireEvent.click(within(draftAttachments).getByRole("button", { name: "Retirer croquis.png" }));
    expect(within(references).getByText("0")).toBeTruthy();
    expect(references.textContent).not.toContain("Cet envoi uniquement");
    expect(within(composer).queryByRole("list", { name: "Pièces jointes" })).toBeNull();
    expect(getByRole("textbox", message).value).toBe(draft);

    expect(composer.contains(references)).toBe(true);
    expect(references.textContent).toContain("Références");
    expect(references.getAttribute("aria-haspopup")).toBe("dialog");
    expect(queryByRole("switch", { name: /Inclure la mémoire narrative/ })).toBeNull();

    const active = {
      _id: "active",
      requestId: "request",
      status: "approval",
      scope: { active: page.id, selection: [] },
      settings: defaultOptions,
      text: "Génère un ciel étoilé",
      plan: JSON.stringify({
        message: "Deux illustrations du ciel.",
        commands: [
          { tool: "generateImage", pageId: page.id, id: "sky", prompt: "Ciel étoilé", bounds: { x: 0, y: 0, width: 300, height: 300 } },
          { tool: "generateImage", pageId: page.id, id: "moon", prompt: "Clair de lune", bounds: { x: 300, y: 0, width: 300, height: 300 } },
        ],
      }),
      attachments: [],
      outputs: [],
      spent: 0,
      costKnown: true,
    };
    updateConversation(true, [active], active._id);
    const field = getByRole("textbox", message);
    const sendButton = () => getByRole("button", { name: "Envoyer" });
    const stopButton = () => getByRole("button", { name: "Arrêter après cet appel" });
    const illustrations = { name: "Illustrations générées" };
    expect(field.disabled).toBe(false);
    expect(sendButton().disabled).toBe(false);
    expect(sendButton().type).toBe("submit");
    expect(sendButton().textContent).toBe("");
    expect(getByRole("button", { name: "Générer 2 images" })).toBeTruthy();
    const visualCheck = getByRole("switch", { name: "Vérifier le rendu avec le Directeur" });
    expect(visualCheck.getAttribute("aria-checked")).toBe("false");
    fireEvent.click(visualCheck);
    expect(visualCheck.getAttribute("aria-checked")).toBe("true");
    expect(getByText(/Le nombre d’appels dépend du rendu. Chaque appel peut être facturé en plus/)).toBeTruthy();
    expect(getByRole("button", { name: "Ouvrir le découpage" }).getAttribute("aria-haspopup")).toBe("dialog");
    expect(getByText("1 planche · 2 cases · 2 illustrations")).toBeTruthy();
    expect(queryByRole("list", illustrations)).toBeNull();

    updateConversation(true, [{
      ...active, status: "planning", plan: undefined, partial: "J’ai repéré deux cases",
      calls: 2, activity: ["Lecture de la planche"], tokens: 320,
    }], active._id);
    expect(within(getByRole("article", { name: "Réponse de l’agent" })).getByText("Agent IA")).toBeTruthy();
    expect(getByText("J’ai repéré deux cases").getAttribute("aria-busy")).toBe("true");
    expect(getByText("Lecture de la planche")).toBeTruthy();
    expect(getByText("2 appels de chat")).toBeTruthy();
    expect(queryByRole("button", { name: "Appliquer" })).toBeNull();
    expect(getByRole("textbox", message)).toBe(field);
    expect(field.disabled).toBe(false);
    expect(queryByRole("button", { name: "Envoyer" })).toBeNull();
    expect(composer.contains(stopButton())).toBe(true);
    expect(stopButton().type).toBe("button");
    expect(stopButton().disabled).toBe(false);
    expect(queryByRole("button", { name: "Écarter la proposition" })).toBeNull();
    await act(async () => {
      // Stop must cancel the default click even when the button immediately returns to submit.
      expect(fireEvent.click(stopButton())).toBe(false);
    });
    expect(planningActions).toEqual([["agent/steps:pause", { id: active._id }]]);
    expect(finished).toHaveLength(0);
    expect(field.value).toBe(draft);

    await act(async () => updateConversation(true, [{
      ...active, status: "failed", plan: undefined, savedStages: 2, resumeStep: "lettering", pauseRequested: true, calls: 2,
    }], active._id));
    expect(getByText(/2 étapes sauvegardées.*préparer les effets et le lettrage/)).toBeTruthy();
    expect(queryByRole("button", { name: "Réessayer" })).toBeNull();
    await act(async () => fireEvent.click(getByRole("button", { name: "Reprendre la préparation" })));
    expect(planningActions[1]).toEqual(["agent/turns:resume", { id: active._id, model: active.settings.chatModel }]);

    await act(async () => {
      updateConversation(true, [{
        ...active, status: "drawing", outputs: ["output-sky"],
        operations: [{ tool: "illustration", image: 2, status: "running", startedAt: Date.now() - 5000 }],
      }], active._id);
    });
    expect(getByRole("textbox", message)).toBe(field);
    expect(field.disabled).toBe(false);
    expect(field.readOnly).toBe(false);
    expect(field.value).toBe(draft);
    expect(composer.contains(stopButton())).toBe(true);
    const mutation = spyOn(client, "mutation");
    await act(async () => {
      fireEvent.keyDown(field, { key: "Enter" });
      fireEvent.submit(composer);
    });
    expect(mutation).not.toHaveBeenCalled();
    mutation.mockRestore();
    const reply = getByRole("article", { name: "Réponse de l’agent" });
    const grid = within(reply).getByRole("list", illustrations);
    const gallery = within(grid);
    const storyboard = within(reply).getByRole("button", { name: "Ouvrir le découpage" });
    expect(storyboard.compareDocumentPosition(grid) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const first = gallery.getByRole("button", { name: "Agrandir « Illustration 1 »" });
    const second = { name: "Agrandir « Illustration 2 »" };
    await waitFor(() => expect(first.querySelector("img")?.src).toStartWith("blob:"));
    expect(gallery.queryByRole("button", second)).toBeNull();
    const progress = gallery.getByRole("status", { name: "Génération en cours" });
    expect(gallery.getAllByRole("listitem")).toEqual([first.closest("li"), progress.closest("li")]);
    expect(progress.textContent).toBe("Image 2 sur 2");
    expect(within(progress.parentElement).getByText(/^\d+ s$/)).toBeTruthy();
    expect(grid.textContent).not.toMatch(/%|Page 1|Case 2/);
    expect(getByRole("button", { name: /^Références · Mémoire narrative/ })).toBeTruthy();
    expect(mode.disabled).toBe(true);
    await act(async () => fireEvent.click(stopButton()));
    expect(finished).toHaveLength(1);
    expect(finished[0]).toEqual({ id: active._id, applied: false });
    const apply = { name: "Appliquer" };
    expect(within(reply).queryByRole("button", apply)).toBeNull();
    const result = {
      ...active, outputs: ["output-sky", "output-moon"], calls: 2, spent: 0.1118,
      costs: {
        chat: { amount: 0.0118, known: true },
        images: [{ amount: 0.04, known: true }, { amount: 0.06, known: true }],
      },
      operations: [
        { tool: "illustration", image: 1, startedAt: 1, durationMs: 1200, status: "done" },
        { tool: "illustration", image: 2, startedAt: 1201, durationMs: 1200, status: "done",
          model: defaultOptions.imageModel, cost: { amount: 0.06, known: true } },
      ],
    };
    await act(async () => {
      updateConversation(true, [{ ...result, status: "ready" }], active._id);
    });
    expect(progress.isConnected).toBe(false);
    expect(gallery.getAllByRole("listitem")).toHaveLength(2);
    expect(gallery.getByRole("button", second).closest("li")).toBe(grid.lastElementChild);
    const total = within(reply).getByText("Coût · 0,1118 $US");
    expect(grid.compareDocumentPosition(total) & dom.window.Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const details = within(reply).getByRole("button", { name: "2 étapes effectuées" });
    expect(details.getAttribute("aria-expanded")).toBe("false");
    await act(async () => fireEvent.click(details));
    const costFor = (label) => within(reply).getByText(label).closest('[data-slot="trace-line"]').textContent;
    expect(costFor("Chat")).toMatch(/0,0118\s\$US/);
    expect(costFor("Illustration 1")).toMatch(/0,04\s\$US/);
    expect(costFor("Illustration 2")).toMatch(/0,06\s\$US/);
    expect(total.isConnected).toBe(true);
    const applyButton = within(reply).getByRole("button", apply);
    expect(applyButton.disabled).toBe(false);
    const discard = within(reply).getByRole("button", { name: /^Écarter/ });
    expect(discard.textContent.trim()).toBe("Écarter");
    expect(applyButton.nextElementSibling).toBe(discard);
    expect(within(reply).queryByRole("button", { name: "Masquer les modifications" })).toBeNull();
    expect(queryByRole("button", { name: "Arrêter après cet appel" })).toBeNull();
    expect(sendButton().disabled).toBe(true);
    const directing = { ...result, status: "ready", settings: { ...result.settings, director: true }, directorStep: 4 };
    const direction = { stage: "looking", savedStages: 1 };
    await act(async () => updateConversation(true, [{ ...directing, direction }], active._id));
    expect(applyButton.disabled).toBe(true);
    await act(async () => fireEvent.click(stopButton()));
    expect(planningActions[2]).toEqual(["agent/director:pause", { id: active._id }]);
    expect(finished).toHaveLength(1);
    await act(async () => updateConversation(true, [{ ...directing, direction: { ...direction, stage: "paused" } }], active._id));
    expect(getByText("Directeur en pause")).toBeTruthy();
    expect(getByText("1 étape sauvegardée")).toBeTruthy();
    expect(upload).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(getByRole("button", { name: "Reprendre l’analyse" })));
    await waitFor(() => expect(planningActions[3]?.[1]).toMatchObject({
      step: 4, compare: false, renders: ["fichier-1"], model: defaultOptions.chatModel,
    }));
    await act(async () => updateConversation(true, [{ ...directing, directorStep: 6, direction: {
      stage: "failed", error: "Comparaison interrompue", plan: result.plan, savedStages: 2,
      fingerprint: planningActions[3][1].fingerprint,
    } }], active._id));
    expect(upload).toHaveBeenCalledTimes(1);
    await act(async () => fireEvent.click(getByRole("button", { name: "Reprendre la comparaison" })));
    await waitFor(() => expect(planningActions[4]?.[1]).toMatchObject({
      step: 6, compare: true, renders: ["fichier-2", "fichier-3"], afterFingerprint: expect.any(String),
    }));
    expect(planningActions[4][0]).toBe("agent/director:resume");
    expect(drawingBlob).toHaveBeenCalledTimes(2);
    await act(async () => {
      updateConversation(true, [{
        ...result, status: "ready", settings: { ...result.settings, director: true },
        direction: { stage: "review", issues: [{ image: 2, correction: "Rétablir la couleur de la lune." }] },
      }], active._id);
    });
    const retouch = getByRole("checkbox", { name: "Retoucher l’illustration 2" });
    expect(retouch.getAttribute("aria-checked")).toBe("false");
    expect(getByRole("button", { name: "Continuer sans retouche" }).disabled).toBe(false);
    expect(queryByRole("button", { name: "Retoucher 1 image" })).toBeNull();
    fireEvent.click(retouch);
    expect(retouches).toEqual([]);
    await act(async () => fireEvent.click(getByRole("button", { name: "Retoucher 1 image" })));
    expect(retouches).toEqual([{ id: active._id, images: [2] }]);
    await act(async () => fireEvent.click(discard));
    expect(finished).toHaveLength(2);
    expect(finished[1]).toEqual({ id: active._id, applied: false });
    expect(drawingBlob).toHaveBeenCalledTimes(2);

    await act(async () => {
      updateConversation(true, [{ ...result, status: "dismissed" }]);
    });
    expect(within(reply).getByText("Coût · 0,1118 $US")).toBeTruthy();
    expect(within(reply).queryByRole("button", apply)).toBeNull();
    expect(field.value).toBe(draft);
    expect(sendButton().disabled).toBe(false);
    expect(gallery.getByRole("button", { name: "Agrandir « Illustration 1 »" })).toBe(first);
    await waitFor(() => expect(gallery.getByRole("button", second).querySelector("img")?.src).toStartWith("blob:"));

    updateConversation(true, [{
      ...active, _id: "new-turn", status: "drawing",
      operations: [{ tool: "illustration", image: 1, status: "running", startedAt: Date.now() - 1200 }],
    }], "new-turn");
    const firstSlot = within(getByRole("list", illustrations));
    expect(firstSlot.getAllByRole("listitem")).toHaveLength(1);
    expect(firstSlot.queryByRole("button")).toBeNull();
    expect(firstSlot.getByRole("status").textContent).toBe("Image 1 sur 2");

    await act(async () => {
      updateConversation(false, [
        {
          _id: "turn",
          settings: defaultOptions,
          status: "answered",
          text: "Mon échange précédent",
          plan: JSON.stringify({ message: "Voici la suite.", commands: [] }),
          attachments: ["reference-page", "reference-photo", "other-page"],
          messageImages: [{ file: "layer-image", name: "La sentinelle" }, { file: "note-image", name: "Case 3" }],
          referencePages: [{ file: "other-page", name: "Page 2" }, { file: "reference-page", name: "Page 1" }],
          outputs: [],
          spent: 0,
          costKnown: true,
        },
      ]);
    });
    expect(getByRole("button", connect)).toBeTruthy();
    const userMessage = getByRole("article", { name: "Votre message" });
    expect(within(userMessage).getByText("Mon échange précédent")).toBeTruthy();
    expect(within(getByRole("article", { name: "Réponse de l’agent" })).getByText("Voici la suite.")).toBeTruthy();
    expect(getByRole("textbox", message)).toBe(field);
    expect(getByRole("button", { name: "Envoyer" }).disabled).toBe(true);
    expect(getByText("Dictée du navigateur")).toBeTruthy();
    const sentAttachments = within(userMessage).getByRole("list", { name: "Pièces jointes" });
    const attachmentButtons = within(sentAttachments).getAllByRole("button");
    expect(attachmentButtons.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Agrandir « Page 1 »",
      "Agrandir « Image jointe 2 »",
      "Agrandir « Page 2 »",
      "Agrandir « La sentinelle »",
      "Agrandir « Case 3 »",
    ]);
    for (const attachment of attachmentButtons) {
      await waitFor(() => expect(attachment.querySelector("img")?.src).toStartWith("blob:"));
    }
    expect(fetchImage).toHaveBeenCalledTimes(7);
    expect(within(userMessage).queryByRole("button", { name: /Retirer/ })).toBeNull();

    const settings = { ...defaultOptionsByProvider.gemini, imageModel: defaultOptionsByProvider.openai.imageModel };
    responses["agent/studio:get"].settings = settings;
    updateConversation(false, [{ ...active, settings }], active._id, { gemini: true });
    expect(queryByRole("button", connect)).toBeNull();
    expect(getByRole("textbox", message).disabled).toBe(false);
    expect(getByText("Chat facturé via Google Gemini")).toBeTruthy();
    const approve = { name: "Générer 2 images" };
    expect(getByRole("button", approve).disabled).toBe(true);
    const revision = getByRole("textbox", message);
    typeText(revision, "Rends le ciel plus sombre");
    fireEvent.click(getByRole("button", { name: "Connecter le fournisseur d’illustrations" }));
    expect(queryByRole("textbox", message)).toBeNull();
    const providerForms = within(getByRole("region", { name: "Connexions IA" }));
    expect(providerForms.queryByRole("link", { name: /Découvrir Pro et Studio/ })).toBeNull();
    const openai = providerForms.getByRole("form", { name: "OpenAI" });
    const collapsedGemini = providerForms.getByRole("button", { name: /^Google Gemini Clé enregistrée/ });
    const geminiMask = `AQ.${"•".repeat("legacy-gemini-".length)}F9M4`;
    expect((await within(collapsedGemini).findByText("F9M4")).parentElement.textContent).toBe(geminiMask);
    expect(providerForms.getAllByRole("form")).toHaveLength(1);
    const openaiKeyForm = within(openai);
    const key = openaiKeyForm.getByLabelText("Clé API OpenAI");
    pasteText(key, "sk-proj-test");
    expect(openaiKeyForm.getByRole("status").textContent).toBe("");
    const openaiKey = "sk-proj-test-openai-X7B2";
    const openaiMask = `sk-proj-${"•".repeat("test-openai-".length)}X7B2`;
    pasteText(key, openaiKey);
    expect(openaiKeyForm.getByText("sk-proj-")).toBeTruthy();
    expect(openaiKeyForm.getByText("•".repeat("test-openai-".length))).toBeTruthy();
    expect(openaiKeyForm.getByText("X7B2")).toBeTruthy();
    expect(openai.textContent).not.toContain("test-openai-");
    fireEvent.keyDown(key, { key: "ArrowLeft" });
    expect(openaiKeyForm.queryByText("sk-proj-")).toBeNull();
    fireEvent.focusOut(key);
    expect(openaiKeyForm.getByText("sk-proj-")).toBeTruthy();
    expect(openaiKeyForm.getByRole("button", { name: "Enregistrer la clé" }).disabled).toBe(false);
    await act(async () => fireEvent.submit(openai));
    expect(savedKeys).toEqual([{ provider: "openai", apiKey: openaiKey }]);
    const editOpenaiKey = { name: /^Remplacer la clé OpenAI/ };
    const studioKeyButton = openaiKeyForm.getByRole("button", editOpenaiKey);
    expect(openai.querySelector("input")).toBeNull();
    expect(previewText(within(studioKeyButton), "X7B2")).toBe(openaiMask);
    fireEvent.click(studioKeyButton);
    const studioReplacement = openaiKeyForm.getByLabelText("Nouvelle clé API OpenAI");
    expect(studioReplacement.value).toBe("");
    expect(studioReplacement.placeholder).toBe(openaiMask);
    expect(dom.window.document.activeElement).toBe(studioReplacement);
    fireEvent.keyDown(studioReplacement, { key: "Escape" });
    expect(openai.querySelector("input")).toBeNull();
    expect(dom.window.document.activeElement).toBe(openaiKeyForm.getByRole("button", editOpenaiKey));
    const savedOpenai = providerForms.getByRole("button", { name: /^OpenAI Clé enregistrée/ });
    expect(savedOpenai.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(savedOpenai);
    expect(providerForms.queryAllByRole("form")).toHaveLength(0);
    expect(previewText(within(savedOpenai), "X7B2")).toBe(openaiMask);

    fireEvent.click(getByRole("button", { name: "Retour à la conversation" }));
    expect(getByRole("textbox", message)).toBe(revision);
    expect(revision.value).toBe("Rends le ciel plus sombre");
    expect(getByRole("button", approve).disabled).toBe(false);
    expect(router.state.location.pathname).toBe("/atelier");

    rerender(renderView(createElement(AgentAccess)));
    const settingsKeys = within(getByRole("region", { name: "Connexions IA" }));
    const openaiCard = settingsKeys.getByRole("button", { name: /^OpenAI Clé enregistrée/ });
    const geminiCard = settingsKeys.getByRole("button", { name: /^Google Gemini Clé enregistrée/ });
    expect(previewText(within(openaiCard), "X7B2")).toBe(openaiMask);
    expect(settingsKeys.queryAllByRole("form")).toHaveLength(0);
    fireEvent.click(openaiCard);
    fireEvent.click(geminiCard);
    expect(settingsKeys.getAllByRole("form")).toHaveLength(2);
    const settingsGemini = within(settingsKeys.getByRole("form", { name: "Google Gemini" }));
    const geminiSettingsKey = settingsGemini.getByRole("button", { name: /^Remplacer la clé Google Gemini/ });
    expect(previewText(within(geminiSettingsKey), "F9M4")).toBe(geminiMask);

    const settingsOpenaiForm = settingsKeys.getByRole("form", { name: "OpenAI" });
    const settingsOpenai = within(settingsOpenaiForm);
    expect(settingsOpenaiForm.querySelector("input")).toBeNull();
    expect(previewText(within(settingsOpenai.getByRole("button", editOpenaiKey)), "X7B2")).toBe(openaiMask);
    const openReplacement = () => {
      fireEvent.click(settingsOpenai.getByRole("button", editOpenaiKey));
      const input = settingsOpenai.getByLabelText("Nouvelle clé API OpenAI");
      expect(input.value).toBe("");
      return input;
    };
    const settingsKey = openReplacement();
    const submitReplacement = { name: "Remplacer la clé" };
    expect(settingsKey.placeholder).toBe(openaiMask);
    expect(settingsOpenai.getByRole("button", submitReplacement).disabled).toBe(true);
    await act(async () => fireEvent.submit(settingsOpenaiForm));
    expect(savedKeys).toHaveLength(1);

    const replacementKey = `sk-proj-${"fictif".repeat(25)}Q5K8`;
    const replacementMask = `sk-proj-${"•".repeat(150)}Q5K8`;
    pasteText(settingsKey, replacementKey);
    expect(settingsOpenai.getByText("Q5K8")).toBeTruthy();
    fireEvent.click(settingsOpenai.getByRole("button", { name: "Annuler" }));
    expect(settingsOpenaiForm.querySelector("input")).toBeNull();
    expect(settingsOpenai.queryByText("Q5K8")).toBeNull();
    const retryKey = openReplacement();
    expect(retryKey.placeholder).toBe(openaiMask);
    pasteText(retryKey, replacementKey);
    expect(settingsOpenai.getByRole("button", submitReplacement).disabled).toBe(false);
    await act(async () => fireEvent.submit(settingsOpenaiForm));
    expect(savedKeys.at(-1)).toEqual({ provider: "openai", apiKey: replacementKey });
    expect(settingsOpenaiForm.querySelector("input")).toBeNull();
    expect(previewText(within(settingsOpenai.getByRole("button", editOpenaiKey)), "Q5K8")).toBe(replacementMask);
    const longPlaceholder = openReplacement();
    expect(longPlaceholder.placeholder).toBe(replacementMask);
    expect(previewText(within(longPlaceholder.parentElement), "Q5K8")).toBe(replacementMask);
    fireEvent.click(settingsOpenai.getByRole("button", { name: "Annuler" }));
    expect(settingsKeys.getAllByRole("form")).toHaveLength(2);

    fireEvent.click(geminiCard);
    expect(settingsKeys.getAllByRole("form").map((form) => form.getAttribute("aria-label"))).toEqual(["OpenAI"]);
    expect(settingsKeys.getByRole("button", { name: "Connecter OpenRouter" })).toBeTruthy();
  } finally {
    cleanup();
    queryClient.clear();
    fetchImage.mockRestore();
    drawingBlob.mockRestore();
    picture.mockRestore();
    upload.mockRestore();
    restore();
  }
});
