import { useEffectEvent, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { FunctionArgs } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxDictationSeconds } from "@my-better-t-app/backend/agent/dictation";
import type { PersonalProvider } from "@my-better-t-app/backend/agent/models";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { DictationError, recognizeDictation, recordDictation, type Recording } from "@/lib/comic/agent/dictation";

type Transcribe = (args: FunctionArgs<typeof api.agent.dictation.transcribe>) => Promise<string>;
export type Dictation = {
  provider?: PersonalProvider;
  disconnected?: boolean;
  transcribe: Transcribe;
  visible: boolean;
  microphone?: RefObject<AbortController | null>;
};

type State =
  | { phase: "requesting" | "transcribing" }
  | { phase: "listening"; stream?: MediaStream; preview: string; stop: () => void };

function errorMessage(error: unknown) {
  if (error instanceof DictationError) return error.message;
  if (error instanceof Error && error.name === "NotAllowedError") return "Autorisez l’accès au micro pour dicter votre message.";
  if (error instanceof Error && error.name === "NotFoundError") return "Aucun micro détecté.";
  if (error instanceof Error && error.name === "NotReadableError") return "Le micro est indisponible ou déjà utilisé.";
  return comicActionMessage(error, "Dictée impossible. Vérifiez le micro et votre connexion.");
}

export function useDictation(
  { provider, transcribe, visible, disconnected, microphone }: Dictation,
  draftKey: string,
  field: RefObject<HTMLTextAreaElement | null>,
  setText: Dispatch<SetStateAction<string>>,
) {
  const session = useRef<AbortController | null>(null);
  const [state, setState] = useState<State | null>(null);

  function cancel() {
    session.current?.abort();
    session.current = null;
    setState(null);
  }

  const onHide = useEffectEvent(() => {
    // A confirmed request may already be billed. Keep its result if only the tab is hidden.
    if (document.hidden && state && state.phase !== "transcribing") cancel();
  });

  // Inactive conversations stay mounted. Never keep listening in a hidden composer.
  useLayoutEffect(() => {
    if (!visible) return;
    function onKeyDown(event: KeyboardEvent) {
      if (session.current && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    }
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", cancel);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", cancel);
      window.removeEventListener("keydown", onKeyDown, true);
      cancel();
    };
  }, [visible, provider, draftKey, disconnected]);

  async function start() {
    if (session.current || !visible || disconnected) return;
    const controller = new AbortController();
    const { signal } = controller;
    // The chat and the annotation popover share one microphone.
    if (microphone) {
      microphone.current?.abort();
      microphone.current = controller;
    }
    session.current = controller;
    setState({ phase: "requesting" });
    let timer: ReturnType<typeof setTimeout> | undefined;
    function ready({ stream, stop }: Recording) {
      if (signal.aborted) return;
      function finish() {
        clearTimeout(timer);
        if (signal.aborted) return;
        if (microphone?.current === controller) microphone.current = null;
        setState({ phase: "transcribing" });
        stop();
      }
      timer = setTimeout(finish, maxDictationSeconds * 1000);
      signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
      setState({ phase: "listening", preview: "", stream, stop: finish });
    }
    try {
      let text: string;
      if (provider) {
        const recording = await recordDictation(signal, ready);
        signal.throwIfAborted();
        text = await transcribe({ provider, ...recording });
      } else {
        text = await recognizeDictation(signal, ready, (preview) => {
          if (!signal.aborted) setState((current) => current?.phase === "listening" ? { ...current, preview } : current);
        });
      }
      if (signal.aborted) return;
      if (!text.trim()) throw new DictationError("Aucune parole détectée. Réessayez en parlant plus près du micro.");
      const transcript = text.trim();
      setText((current) => current && !/\s$/.test(current) ? current + " " + transcript : current + transcript);
      field.current?.focus({ preventScroll: true });
    } catch (error) {
      if (!signal.aborted) toast.error(errorMessage(error));
    } finally {
      clearTimeout(timer);
      if (microphone?.current === controller) microphone.current = null;
      if (session.current === controller) {
        session.current = null;
        setState(null);
      }
    }
  }

  return { state, start, cancel };
}
