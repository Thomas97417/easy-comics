import { connectedPersonalProvider, providerForModel, type AgentOptions, type PersonalProvider, type ProviderConnections } from "./models";

// Leave space for base64 encoding in the 5 MiB limit on Node action arguments.
export const maxDictationBytes = 3 * 1024 * 1024;
export const maxDictationSeconds = 120;
export type DictationFormat = "webm" | "mp4" | "ogg";

export const dictationModels = {
  openrouter: { label: "Whisper Large V3 Turbo", model: "openai/whisper-large-v3-turbo" },
  gemini: { label: "Gemini Transcribe 1", model: "gemini-transcribe-1" },
  openai: { label: "GPT-Transcribe", model: "gpt-transcribe" },
} as const satisfies Record<PersonalProvider, { label: string; model: string }>;

export function resolveDictation({ chatModel, dictation = "auto" }: AgentOptions, connections: ProviderConnections) {
  const chat = providerForModel(chatModel);
  const personal = connectedPersonalProvider(connections, chat === "trame" ? undefined : chat);
  // Trame covers chat and images. Automatic dictation uses the browser in this mode.
  const automatic = chat === "trame" ? undefined : personal;
  // An explicit choice must never silently bill a different account.
  const provider = !personal || dictation === "browser" ? undefined : dictation === "auto" ? automatic : dictation;
  return { automatic, provider, disconnected: !!provider && !connections[provider] };
}
