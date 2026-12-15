import { maxDictationBytes, type DictationFormat } from "@my-better-t-app/backend/agent/dictation";

export class DictationError extends Error {}

export type Recording = { stop: () => void; stream?: MediaStream };
type Ready = (recording: Recording) => void;

function audioFormat(mime: string): DictationFormat {
  switch (mime.split(";")[0]) {
    case "audio/webm": return "webm";
    case "audio/ogg": return "ogg";
    case "audio/mp4": return "mp4";
    default: throw new DictationError("Ce navigateur ne propose pas de format audio compatible.");
  }
}

export async function recordDictation(signal: AbortSignal, ready: Ready) {
  const { mediaDevices } = window.navigator;
  if (!mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new DictationError("Enregistrement indisponible. Utilisez un navigateur compatible en HTTPS.");
  }

  const stream = await mediaDevices.getUserMedia({ audio: true });
  try {
    signal.throwIfAborted();
    const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"]
      .find((mime) => window.MediaRecorder.isTypeSupported?.(mime));
    const recorder = new window.MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 });
    const chunks: Blob[] = [];
    const blob = await new Promise<Blob>((resolve, reject) => {
      let confirmed = false;
      recorder.ondataavailable = ({ data }) => {
        if (data.size) chunks.push(data);
      };
      recorder.onerror = () => reject(new DictationError("L’enregistrement a échoué. Vérifiez votre micro."));
      recorder.onstop = () => {
        if (!confirmed) return reject(new DictationError("L’enregistrement a été interrompu."));
        resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || mimeType }));
      };
      signal.addEventListener("abort", () => {
        if (recorder.state !== "inactive") recorder.stop();
        reject(signal.reason);
      }, { once: true });
      recorder.start();
      ready({
        stream,
        stop: () => {
          if (recorder.state === "recording") {
            confirmed = true;
            recorder.stop();
          }
        },
      });
    });
    if (!blob.size) throw new DictationError("Enregistrement vide. Vérifiez votre micro.");
    if (blob.size > maxDictationBytes) throw new DictationError("Enregistrement trop volumineux. Dictez un texte plus court.");
    return { format: audioFormat(blob.type), audio: await blob.arrayBuffer() };
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}

// The recognition constructor is still vendor-prefixed in some browsers.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: () => void;
  onresult: (event: { results: SpeechRecognitionResultList }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionConstructor = new () => Recognition;

export function speechRecognition() {
  if (typeof window === "undefined") return;
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function recognizeDictation(signal: AbortSignal, ready: Ready, preview: (text: string) => void) {
  const Speech = speechRecognition();
  if (!Speech) {
    throw new DictationError("Ce navigateur ne prend pas en charge la dictée. Essayez un autre navigateur ou connectez un fournisseur IA.");
  }
  const speech = new Speech();
  speech.lang = "fr-FR";
  speech.continuous = true;
  speech.interimResults = true;
  return new Promise<string>((resolve, reject) => {
    let text = "";
    speech.onstart = () => ready({ stop: () => speech.stop() });
    speech.onresult = ({ results }) => {
      // The list contains all final segments and replaces the provisional tail.
      text = Array.from(results, (result) => result[0].transcript.trim()).filter(Boolean).join(" ");
      preview(text);
    };
    speech.onerror = ({ error }) => {
      const messages: Record<string, string> = {
        "not-allowed": "Autorisez l’accès au micro pour dicter votre message.",
        "service-not-allowed": "Autorisez la reconnaissance vocale dans votre navigateur.",
        "audio-capture": "Aucun micro disponible. Vérifiez votre périphérique.",
        "no-speech": "Aucune parole détectée. Réessayez en parlant plus près du micro.",
        network: "Le service de dictée du navigateur est inaccessible. Vérifiez votre connexion.",
      };
      reject(new DictationError(messages[error] ?? "La dictée du navigateur a été interrompue."));
    };
    speech.onend = () => resolve(text);
    signal.addEventListener("abort", () => {
      speech.abort();
      reject(signal.reason);
    }, { once: true });
    speech.start();
  });
}
