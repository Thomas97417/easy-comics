import { connectedProvider, providerForModel, type AgentOptions, type AgentProvider, type ProviderConnections } from "./models";

// Leave space for base64 encoding in the 5 MiB limit on Node action arguments.
export const maxDictationBytes = 3 * 1024 * 1024;
export const maxDictationSeconds = 120;
export type DictationFormat = "webm" | "mp4" | "ogg";

export const dictationModels = {
  openrouter: { label: "Whisper Large V3 Turbo", model: "openai/whisper-large-v3-turbo" },
  gemini: { label: "Gemini Transcribe 1", model: "gemini-transcribe-1" },
  openai: { label: "GPT-Transcribe", model: "gpt-transcribe" },
} as const satisfies Record<AgentProvider, { label: string; model: string }>;

export function resolveDictation({ chatModel, dictation = "auto" }: AgentOptions, connections: ProviderConnections) {
  const automatic = connectedProvider(connections, providerForModel(chatModel));
  // An explicit choice must never silently bill a different account.
  const provider = !automatic || dictation === "browser" ? undefined : dictation === "auto" ? automatic : dictation;
  return { automatic, provider, disconnected: !!provider && !connections[provider] };
}
