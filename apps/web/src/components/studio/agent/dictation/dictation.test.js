import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { toast } from "@/components/ui/toast";
import { newPage } from "@/lib/comic/model";

const env = { VITE_CONVEX_URL: "http://localhost:3210", VITE_CONVEX_SITE_URL: "http://localhost:3211" };
const saved = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
Object.assign(process.env, env);
const { Composer } = await import("../composer");
for (const [key, value] of Object.entries(saved)) {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

let previous;
beforeEach(() => {
  const { window } = new JSDOM("<!doctype html>", { pretendToBeVisual: true });
  const globals = { window, document: window.document, Element: window.Element, HTMLElement: window.HTMLElement };
  previous = Object.fromEntries(Object.keys(globals).map((key) => [key, globalThis[key]]));
  Object.assign(globalThis, globals);
  window.HTMLElement.prototype.attachEvent = () => {};
  window.HTMLElement.prototype.detachEvent = () => {};
  window.MediaRecorder = class {
    static isTypeSupported(type) { return type.startsWith("audio/webm"); }
    constructor(_, { mimeType }) { this.mimeType = mimeType; }
    start() { this.state = "recording"; }
    stop() {
      this.state = "inactive";
      this.ondataavailable({ data: new Blob(["début"]) });
      this.ondataavailable({ data: new Blob([" fin"]) });
      this.onstop();
    }
  };
});
afterEach(() => {
  cleanup();
  window.close();
  Object.assign(globalThis, previous);
  mock.restore();
});

function mount(provider = "openai", { connected = !!provider, disconnected = false } = {}) {
  const page = newPage("Page 1");
  const stop = mock();
  const stream = { getTracks: () => [{ stop }] };
  const getUserMedia = mock(async () => stream);
  window.navigator.mediaDevices = { getUserMedia };
  const submit = mock(async () => false);
  const transcribe = mock(async () => "Une bulle !");
  const composer = (visible) => createElement(Composer, {
    editor: { page, comic: { pages: [page] }, selectedEntries: [], selectedLayers: [] },
    chatProvider: "openai", submit, empty: true,
    dictation: { provider, visible, transcribe, disconnected }, connected, needsConnection: !connected,
  });
  const ui = render(composer(true));
  const click = (name) => act(async () => fireEvent.click(ui.getByRole("button", { name })));
  const field = ui.getByRole("textbox");
  return { field, ui, stop, getUserMedia, transcribe, stream, submit,
    click, hide: () => ui.rerender(composer(false)) };
}

test("la validation libère le micro et complète le brouillon sans envoyer le message", async () => {
  const { field, click, submit, transcribe, stop, ui } = mount();
  await click("Ajouter un cartouche");
  const draft = field.value;
  expect(draft).toStartWith("Ajoute un cartouche");
  await click("Dicter le message");
  expect(ui.getByRole("status").textContent).toBe("Dictée en cours");
  expect(transcribe).not.toHaveBeenCalled();
  fireEvent.keyDown(field, { key: "Enter" });
  await click("Valider la dictée");
  expect(stop).toHaveBeenCalledTimes(1);
  expect(transcribe).toHaveBeenCalledTimes(1);
  const [request] = transcribe.mock.calls[0];
  expect(request).toMatchObject({ provider: "openai", format: "webm" });
  expect(new TextDecoder().decode(request.audio)).toBe("début fin");
  expect(document.activeElement).toBe(field);
  expect(field.value).toBe(draft + " Une bulle !");
  await click("Dicter le message");
  await click("Valider la dictée");
  expect(field.value).toBe(draft + " Une bulle ! Une bulle !");
  expect(submit).not.toHaveBeenCalled();
  await click("Envoyer");
  expect(submit).toHaveBeenCalledWith(field.value, [], true);
});

test("l’annulation, Échap et le changement de conversation coupent le micro sans appel payant", async () => {
  const { field, click, hide, transcribe, stop } = mount();
  await click("Ajouter un cartouche");
  const draft = field.value;
  await click("Dicter le message");
  await click("Annuler la dictée");
  await click("Dicter le message");
  await act(async () => fireEvent.keyDown(window, { key: "Escape" }));
  await click("Dicter le message");
  await act(async () => hide());
  expect(stop).toHaveBeenCalledTimes(3);
  expect(transcribe).not.toHaveBeenCalled();
  expect(field.value).toBe(draft);
});

test("une autorisation accordée après annulation libère immédiatement le micro", async () => {
  const { click, getUserMedia, stream, stop, transcribe } = mount();
  const pending = Promise.withResolvers();
  getUserMedia.mockReturnValue(pending.promise);
  await click("Dicter le message");
  await click("Annuler la dictée");
  await act(async () => pending.resolve(stream));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(transcribe).not.toHaveBeenCalled();
});

test("la réponse tardive d’une transcription annulée n’écrase pas la suivante", async () => {
  const { click, field, transcribe, ui } = mount("gemini");
  const pending = Promise.withResolvers();
  transcribe.mockReturnValueOnce(pending.promise);
  await click("Dicter le message");
  await click("Valider la dictée");
  expect(ui.getByRole("status").textContent).toBe("Transcription…");
  await click("Annuler la dictée");
  await click("Dicter le message");
  await click("Valider la dictée");
  await act(async () => pending.resolve("Ancienne réponse"));
  expect(field.value).toBe("Une bulle !");
});

test("masquer l’onglet coupe le micro mais conserve une transcription déjà demandée", async () => {
  const { click, field, stop, transcribe } = mount();
  function visibility(hidden) {
    Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
    document.dispatchEvent(new window.Event("visibilitychange"));
  }
  await click("Dicter le message");
  await act(async () => visibility(true));
  expect(stop).toHaveBeenCalledTimes(1);
  expect(transcribe).not.toHaveBeenCalled();
  visibility(false);
  const pending = Promise.withResolvers();
  transcribe.mockReturnValueOnce(pending.promise);
  await click("Dicter le message");
  await click("Valider la dictée");
  await act(async () => {
    visibility(true);
    pending.resolve("Texte confirmé");
  });
  expect(field.value).toBe("Texte confirmé");
});

test("un refus du micro ou du fournisseur préserve la saisie sans changer de service", async () => {
  const { click, getUserMedia, field, transcribe } = mount();
  const error = spyOn(toast, "error").mockImplementation(() => {});
  window.SpeechRecognition = mock();
  getUserMedia.mockRejectedValueOnce(new DOMException("refus", "NotAllowedError"));
  await click("Ajouter un cartouche");
  const draft = field.value;
  await click("Dicter le message");
  expect(error.mock.calls[0][0]).toContain("Autorisez");
  transcribe.mockRejectedValueOnce(new Error("erreur réseau"));
  await click("Dicter le message");
  await click("Valider la dictée");
  expect(error).toHaveBeenCalledTimes(2);
  expect(window.SpeechRecognition).not.toHaveBeenCalled();
  expect(field.value).toBe(draft);
});

test("Web Speech laisse les outils et l’envoi disponibles avec un compte IA connecté", async () => {
  window.SpeechRecognition = class {
    start() {
      this.onstart();
      this.onresult({ results: [[{ transcript: "Une nuit d’été." }]] });
    }
    stop() { this.onend(); }
  };
  const { click, field, ui, transcribe, getUserMedia, submit } = mount(null, { connected: true });
  await click("Dicter le message");
  await click("Valider la dictée");
  expect(field.value).toBe("Une nuit d’été.");
  expect(transcribe).not.toHaveBeenCalled();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(ui.getByRole("button", { name: "Ajouter une pièce jointe" })).toBeTruthy();
  await click("Envoyer");
  expect(submit).toHaveBeenCalledWith(field.value, [], true);
});

test("un fournisseur de dictée déconnecté bloque uniquement le micro", async () => {
  const { ui, click, submit, getUserMedia } = mount("gemini", { disconnected: true });
  const mic = ui.getByRole("button", { name: "Dicter le message" });
  expect(mic.disabled).toBe(true);
  expect(mic.getAttribute("aria-description")).toContain("Google Gemini");
  await click("Ajouter un cartouche");
  await click("Envoyer");
  expect(submit).toHaveBeenCalledTimes(1);
  expect(getUserMedia).not.toHaveBeenCalled();
});

test("l’annulation Web Speech ignore les résultats tardifs et signale les navigateurs incompatibles", async () => {
  const { click, field, transcribe, getUserMedia } = mount(null);
  const error = spyOn(toast, "error").mockImplementation(() => {});
  await click("Dicter le message");
  expect(error.mock.calls[0][0]).toContain("ne prend pas en charge");
  const abort = mock();
  window.SpeechRecognition = class {
    start() { this.onstart(); }
    abort() {
      abort();
      this.onresult({ results: [[{ transcript: "Ignorer" }]] });
      this.onend();
    }
  };
  await click("Dicter le message");
  await click("Annuler la dictée");
  expect(abort).toHaveBeenCalledTimes(1);
  expect(transcribe).not.toHaveBeenCalled();
  expect(getUserMedia).not.toHaveBeenCalled();
  expect(field.value).toBe("");
});
