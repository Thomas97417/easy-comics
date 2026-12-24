// Catalog order determines the subscription page order and breaks usage ties in the agent menu.
// Keep IDs stable because conversations persist them.
export const trameChat = {
  "trame/flash-lite": {
    label: "Claude Haiku 5.5", model: "anthropic/claude-haiku-5.5",
    provider: "trame", tier: "pro", usage: "Économique",
  },
  "trame/flash": {
    label: "Gemini 3.8 Flash", model: "google/gemini-3.8-flash",
    provider: "trame", tier: "pro", usage: "Standard",
  },
  "trame/sonnet": {
    label: "Claude Sonnet 5.5", model: "anthropic/claude-sonnet-5.5",
    provider: "trame", tier: "studio", usage: "Élevée",
    benefit: "Affinez le rythme du scénario et donnez une voix distincte à chaque personnage.",
  },
  "trame/hydrogen": {
    label: "Gemini 4 Hydrogen", model: "google/gemini-4-hydrogen",
    provider: "trame", tier: "studio", usage: "Élevée",
    benefit: "Préparez des découpages complexes en tenant compte des planches et des fiches de personnages.",
  },
} as const;

export const trameImages = {
  "trame/seedream": {
    label: "Seedream 5.0 Flash", model: "bytedance-seed/seedream-5-0-flash",
    provider: "trame", tier: "pro", usage: "Économique",
  },
  "trame/nano-banana": {
    label: "Nano Banana 2.1", model: "google/gemini-nano-banana-2.1",
    provider: "trame", tier: "pro", usage: "Standard",
  },
  "trame/nano-banana-3": {
    label: "Nano Banana 3", model: "google/gemini-nano-banana-3",
    provider: "trame", tier: "studio", usage: "Standard",
    benefit: "Déclinez un personnage à partir de vos références et retouchez les détails de la scène.",
  },
  "trame/sunburst": {
    label: "GPT Image 2.6 Sunburst", model: "openai/gpt-image-2.6-sunburst",
    provider: "trame", tier: "studio", usage: "Élevée",
    benefit: "Travaillez les compositions détaillées, des scènes à plusieurs personnages aux couvertures.",
  },
} as const;

const included = { ...trameChat, ...trameImages };
type IncludedModel = (typeof included)[keyof typeof included];
export type ModelUsage = IncludedModel["usage"];

export function studioOnly(id: string) {
  return included[id as keyof typeof included]?.tier === "studio";
}

// Usage is a relative estimate for display. A personal model never inherits the subscription gate.
function personalModels<T extends IncludedModel>(models: Record<string, T>) {
  return Object.fromEntries(Object.values(models).map(({ model, label, usage }) => [
    model, { label, model, usage, provider: "openrouter" },
  ])) as Record<T["model"], Pick<T, "label" | "model" | "usage"> & { provider: "openrouter" }>;
}

const sol = { label: "GPT‑6.1 Sol", usage: "Élevée" } as const;
const flare = { label: "GPT Image 2.6 Flare", usage: "Élevée" } as const;

export const chatModels = {
  ...trameChat,
  ...personalModels(trameChat),
  // Keep the old OpenRouter models, and distinguish GPT via OpenRouter from the direct OpenAI key.
  "openrouter/gpt-6.1-sol": { ...sol, provider: "openrouter", model: "openai/gpt-6.1-sol" },
  "google/gemini-3.5-flash": {
    label: "Gemini 3.5 Flash", provider: "openrouter", model: "google/gemini-3.5-flash", usage: "Élevée",
  },
  "google/gemini-3.1-flash-lite": {
    label: "Gemini 3.1 Flash Lite", provider: "openrouter", model: "google/gemini-3.1-flash-lite", usage: "Économique",
  },
  "gemini/gemini-3.8-flash": {
    label: "Gemini 3.8 Flash", provider: "gemini", model: "gemini-3.8-flash", usage: trameChat["trame/flash"].usage,
  },
  "openai/gpt-6.1-sol": { ...sol, provider: "openai", model: "gpt-6.1-sol" },
} as const;

export const imageModels = {
  ...trameImages,
  ...personalModels(trameImages),
  "openrouter/gpt-image-2.6-flare": { ...flare, provider: "openrouter", model: "openai/gpt-image-2.6-flare" },
  "bytedance-seed/seedream-4.5": {
    label: "Seedream 4.5", provider: "openrouter", model: "bytedance-seed/seedream-4.5", usage: "Standard",
  },
  "gemini/gemini-nano-banana-2.1": {
    label: "Nano Banana 2.1", provider: "gemini", model: "gemini-nano-banana-2.1", usage: trameImages["trame/nano-banana"].usage,
  },
  "openai/gpt-image-2.6-flare": { ...flare, provider: "openai", model: "gpt-image-2.6-flare" },
} as const;
