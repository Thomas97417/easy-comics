import { z } from "zod";

const personalProviderNames = {
  openrouter: "OpenRouter",
  gemini: "Google Gemini",
  openai: "OpenAI",
} as const;

export const providerNames = { trame: "Trame", ...personalProviderNames } as const;
export type PersonalProvider = keyof typeof personalProviderNames;
export type AgentProvider = keyof typeof providerNames;
export type DirectProvider = Exclude<PersonalProvider, "openrouter">;
export type ProviderConnections = Record<AgentProvider, boolean>;

export function connectedPersonalProvider(connections: ProviderConnections, preferred?: PersonalProvider) {
  if (preferred && connections[preferred]) return preferred;
  return (Object.keys(personalProviderNames) as PersonalProvider[]).find((provider) => connections[provider]);
}

type AgentModel = { label: string; provider: AgentProvider; model: string };

// The Trame catalogue is deliberately opt-in. The stored id identifies the
// payer even when the underlying OpenRouter model is the same.
export const trameChat = {
  "trame/flash": { label: "Gemini 3.5 Flash", provider: "trame", model: "google/gemini-3.5-flash", usage: "Standard" },
  "trame/flash-lite": { label: "Gemini 3.1 Flash Lite", provider: "trame", model: "google/gemini-3.1-flash-lite", usage: "Économique" },
} as const;

export const trameImages = {
  "trame/seedream": { label: "Seedream 4.5", provider: "trame", model: "bytedance-seed/seedream-4.5", usage: "Standard" },
  "trame/nano-banana": { label: "Nano Banana 2.1", provider: "trame", model: "google/gemini-nano-banana-2.1", usage: "Élevée" },
} as const;

export const chatModels = {
  ...trameChat,
  "google/gemini-3.5-flash": { label: "Gemini 3.5 Flash", provider: "openrouter", model: "google/gemini-3.5-flash" },
  "google/gemini-3.1-flash-lite": { label: "Gemini 3.1 Flash Lite", provider: "openrouter", model: "google/gemini-3.1-flash-lite" },
  "gemini/gemini-3.8-flash": { label: "Gemini 3.8 Flash", provider: "gemini", model: "gemini-3.8-flash" },
  "openai/gpt-6.1-sol": { label: "GPT‑6.1 Sol", provider: "openai", model: "gpt-6.1-sol" },
} as const satisfies Record<string, AgentModel>;

export const imageModels = {
  ...trameImages,
  "bytedance-seed/seedream-4.5": { label: "Seedream 4.5", provider: "openrouter", model: "bytedance-seed/seedream-4.5" },
  "google/gemini-nano-banana-2.1": { label: "Nano Banana 2.1", provider: "openrouter", model: "google/gemini-nano-banana-2.1" },
  "gemini/gemini-nano-banana-2.1": { label: "Nano Banana 2.1", provider: "gemini", model: "gemini-nano-banana-2.1" },
  "openai/gpt-image-2.6-flare": { label: "GPT Image 2.6 Flare", provider: "openai", model: "gpt-image-2.6-flare" },
} as const satisfies Record<string, AgentModel>;

const optionKeys = <T extends string>(models: Record<T, unknown>) => Object.keys(models) as T[];

export const agentRoles = {
  general: "Généraliste",
  writer: "Scénariste",
  illustrator: "Illustrateur",
  lettering: "Lettrage",
} as const;
export type AgentRole = keyof typeof agentRoles;
export const maxPlanningCalls = 3;

export const optionsSchema = z.strictObject({
  direct: z.boolean(),
  role: z.enum(optionKeys(agentRoles)).optional(),
  chatModel: z.enum(optionKeys(chatModels)),
  imageModel: z.enum(optionKeys(imageModels)),
  dictation: z.enum(["auto", "browser", ...optionKeys(personalProviderNames)]).optional(),
});

export type AgentOptions = z.infer<typeof optionsSchema>;

export const defaultOptions: AgentOptions = {
  direct: false,
  chatModel: "google/gemini-3.5-flash",
  imageModel: "bytedance-seed/seedream-4.5",
};

export const defaultOptionsByProvider: Record<AgentProvider, AgentOptions> = {
  trame: { direct: false, chatModel: "trame/flash", imageModel: "trame/seedream" },
  openrouter: defaultOptions,
  gemini: { direct: false, chatModel: "gemini/gemini-3.8-flash", imageModel: "gemini/gemini-nano-banana-2.1" },
  openai: { direct: false, chatModel: "openai/gpt-6.1-sol", imageModel: "openai/gpt-image-2.6-flare" },
};

export function providerForModel(model: string): AgentProvider {
  return (
    chatModels[model as keyof typeof chatModels]?.provider ??
    imageModels[model as keyof typeof imageModels]?.provider ??
    "openrouter"
  );
}
