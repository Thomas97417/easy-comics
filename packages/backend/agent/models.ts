import { z } from "zod";

export const providerNames = {
  openrouter: "OpenRouter",
  gemini: "Google Gemini",
  openai: "OpenAI",
} as const;

export type AgentProvider = keyof typeof providerNames;
export type DirectProvider = Exclude<AgentProvider, "openrouter">;
export type ProviderConnections = Record<AgentProvider, boolean>;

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

const modelNames = <T extends string>(models: Record<T, AgentModel>) => Object.keys(models) as T[];

export const optionsSchema = z.strictObject({
  direct: z.boolean(),
  chatModel: z.enum(modelNames(chatModels)),
  imageModel: z.enum(modelNames(imageModels)),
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
