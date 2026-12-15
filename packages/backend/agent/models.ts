import { z } from "zod";

export const providerNames = {
  openrouter: "OpenRouter",
  gemini: "Google Gemini",
  openai: "OpenAI",
} as const;

export type AgentProvider = keyof typeof providerNames;
export type DirectProvider = Exclude<AgentProvider, "openrouter">;
export type ProviderConnections = Record<AgentProvider, boolean>;

export function connectedProvider(connections: ProviderConnections, preferred?: AgentProvider) {
  if (preferred && connections[preferred]) return preferred;
  return (Object.keys(providerNames) as AgentProvider[]).find((provider) => connections[provider]);
}

type AgentModel = { label: string; provider: AgentProvider; model: string };

export const chatModels = {
  "google/gemini-3.5-flash": { label: "Gemini 3.5 Flash", provider: "openrouter", model: "google/gemini-3.5-flash" },
  "google/gemini-3.1-flash-lite": { label: "Gemini 3.1 Flash Lite", provider: "openrouter", model: "google/gemini-3.1-flash-lite" },
  "gemini/gemini-3.8-flash": { label: "Gemini 3.8 Flash", provider: "gemini", model: "gemini-3.8-flash" },
  "openai/gpt-6.1-sol": { label: "GPT‑6.1 Sol", provider: "openai", model: "gpt-6.1-sol" },
} as const satisfies Record<string, AgentModel>;

export const imageModels = {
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
  dictation: z.enum(["auto", "browser", ...optionKeys(providerNames)]).optional(),
});

export type AgentOptions = z.infer<typeof optionsSchema>;

export const defaultOptions: AgentOptions = {
  direct: false,
  chatModel: "google/gemini-3.5-flash",
  imageModel: "bytedance-seed/seedream-4.5",
};

export const defaultOptionsByProvider: Record<AgentProvider, AgentOptions> = {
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
