import { useEffect, useRef, useState } from "react";
import { Check, LoaderCircle, Mic, MicOff, X } from "lucide-react";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { IconButton } from "../../studio-controls";
import { ActionTooltip } from "../action-tooltip";
import type { useDictation } from "./use-dictation";

type Controls = ReturnType<typeof useDictation>;

export function DictationButton({ provider, start, disabled, disconnected }: {
  provider?: AgentProvider; start: Controls["start"]; disabled?: boolean; disconnected?: boolean;
}) {
  const hint = disconnected && provider
    ? "Reconnectez " + providerNames[provider] + " ou changez la dictée dans Modèles et réglages."
    : provider
    ? "Dicter le message · " + providerNames[provider] + " peut facturer la transcription séparément."
    : "Dicter le message avec la reconnaissance vocale du navigateur";
  const Icon = disconnected ? MicOff : Mic;
  return (
    <ActionTooltip description={hint} disabled={disabled || disconnected}>
      <IconButton
        label="Dicter le message"
        title={undefined}
        className="size-7 rounded-full text-foreground"
        disabled={disabled || disconnected}
        aria-description={hint}
        onClick={start}
      >
        <Icon aria-hidden="true" strokeWidth={1.75} />
      </IconButton>
    </ActionTooltip>
  );
}

function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <span role="timer" className="text-xs font-medium tabular-nums">
      {String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}
    </span>
  );
}

function Waveform({ stream }: { stream: MediaStream }) {
  const bars = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!bars.current || !window.AudioContext || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const elements = Array.from(bars.current.children) as HTMLElement[];
    let context: AudioContext | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    try {
      context = new window.AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      const heights = elements.map(() => 2);
      timer = setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, value) => sum + value * value, 0) / samples.length);
        heights.shift();
        heights.push(Math.min(24, 2 + rms * 180));
        elements.forEach((bar, i) => { bar.style.height = heights[i] + "px"; });
      }, 80);
    } catch {
      // The level meter is optional. Recording can continue without Web Audio.
    }
    return () => {
      clearInterval(timer);
      void context?.close();
    };
  }, [stream]);
  return (
    <div ref={bars} aria-hidden="true" className="flex h-7 min-w-0 flex-1 items-center justify-between gap-px">
      {Array.from({ length: 32 }, (_, i) => (
        <span key={i} className="h-0.5 w-0.5 rounded-full bg-foreground/75" />
      ))}
    </div>
  );
}

export function DictationBar({ state, cancel }: { state: NonNullable<Controls["state"]>; cancel: Controls["cancel"] }) {
  const listening = state.phase === "listening";
  const label = listening ? "Dictée en cours" : state.phase === "requesting" ? "Accès au micro…" : "Transcription…";
  return (
    <div className="flex h-8 min-w-0 flex-1 items-center gap-2 pl-1.5">
      <span role="status" className={listening ? "sr-only" : "flex flex-1 items-center gap-2 text-xs text-muted-foreground"}>
        {!listening && <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" />}
        {label}
      </span>
      {listening && (
        <>
          <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-destructive motion-safe:animate-pulse" />
          <Timer />
          {state.stream ? <Waveform stream={state.stream} /> : (
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{state.preview || "Parlez…"}</span>
          )}
        </>
      )}
      <IconButton label="Annuler la dictée" className="size-7 rounded-full" onClick={cancel}>
        <X aria-hidden="true" />
      </IconButton>
      {listening && (
        <Button type="button" size="icon-sm" className="rounded-full" aria-label="Valider la dictée"
          title="Valider la dictée" onClick={state.stop}>
          <Check aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
