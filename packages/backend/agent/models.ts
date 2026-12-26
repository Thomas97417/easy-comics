import { z } from "zod";
import { chatModels, imageModels, trameChat, trameImages } from "./catalog";

export { chatModels, imageModels, trameChat, trameImages, studioOnly, type ModelUsage } from "./catalog";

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

const optionKeys = <T extends string>(models: Record<T, unknown>) => Object.keys(models) as T[];

export const maxConversationTitle = 60;
export const maxPlanningCalls = 3;

export const optionsSchema = z.strictObject({
  direct: z.boolean(),
  director: z.boolean().optional(),
  includeMemory: z.boolean().optional(),
  includeStoryPlan: z.boolean().optional(),
  chatModel: z.enum(optionKeys(chatModels)),
  imageModel: z.enum(optionKeys(imageModels)),
  dictation: z.enum(["auto", "browser", ...optionKeys(personalProviderNames)]).optional(),
});

export type AgentOptions = z.infer<typeof optionsSchema>;

const trameDefaults = {
  direct: false,
  chatModel: "trame/flash-lite",
  imageModel: "trame/seedream",
} satisfies AgentOptions;

export const defaultOptions: AgentOptions = {
  direct: false,
  chatModel: trameChat[trameDefaults.chatModel].model,
  imageModel: trameImages[trameDefaults.imageModel].model,
};

export const defaultOptionsByProvider: Record<AgentProvider, AgentOptions> = {
  trame: trameDefaults,
  openrouter: defaultOptions,
  gemini: { direct: false, chatModel: "gemini/gemini-3.8-flash", imageModel: "gemini/gemini-nano-banana-2.1" },
  openai: { direct: false, chatModel: "openai/gpt-6.1-sol", imageModel: "openai/gpt-image-2.6-flare" },
};

export function initialModelOptions(connections: ProviderConnections) {
  const provider = connections.trame ? "trame" : connectedPersonalProvider(connections) ?? "openrouter";
  return defaultOptionsByProvider[provider];
}

export function modelProviders({ chatModel, imageModel }: { chatModel: string; imageModel: string }) {
  return { chat: providerForModel(chatModel), images: providerForModel(imageModel) };
}

export function providerForModel(model: string): AgentProvider {
  return (
    chatModels[model as keyof typeof chatModels]?.provider ??
    imageModels[model as keyof typeof imageModels]?.provider ??
    "openrouter"
  );
}
