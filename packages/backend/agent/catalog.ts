// Trame IDs are persisted in conversations. Keep the original default and
// economy slots stable when upgrading the underlying OpenRouter models.
export const trameChat = {
  "trame/flash": {
    label: "Gemini 3.8 Flash", model: "google/gemini-3.8-flash",
    provider: "trame", tier: "pro", usage: "Standard",
  },
  "trame/flash-lite": {
    label: "Claude Haiku 5.5", model: "anthropic/claude-haiku-5.5",
    provider: "trame", tier: "pro", usage: "Économique",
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
export function studioOnly(id: string) {
  return included[id as keyof typeof included]?.tier === "studio";
}

// A personal model has its own payer ID and never inherits the subscription gate.
function personalModels<T extends { label: string; model: string }>(models: Record<string, T>) {
  return Object.fromEntries(Object.values(models).map(({ model, label }) => [
    model, { label, model, provider: "openrouter" },
  ])) as Record<T["model"], { label: string; model: T["model"]; provider: "openrouter" }>;
}

export const chatModels = {
  ...trameChat,
  ...personalModels(trameChat),
  // Keep the old OpenRouter models, and distinguish GPT via OpenRouter from the direct OpenAI key.
  "openrouter/gpt-6.1-sol": { label: "GPT‑6.1 Sol", provider: "openrouter", model: "openai/gpt-6.1-sol" },
  "google/gemini-3.5-flash": { label: "Gemini 3.5 Flash", provider: "openrouter", model: "google/gemini-3.5-flash" },
  "google/gemini-3.1-flash-lite": { label: "Gemini 3.1 Flash Lite", provider: "openrouter", model: "google/gemini-3.1-flash-lite" },
  "gemini/gemini-3.8-flash": { label: "Gemini 3.8 Flash", provider: "gemini", model: "gemini-3.8-flash" },
  "openai/gpt-6.1-sol": { label: "GPT‑6.1 Sol", provider: "openai", model: "gpt-6.1-sol" },
} as const;

export const imageModels = {
  ...trameImages,
  ...personalModels(trameImages),
  "openrouter/gpt-image-2.6-flare": { label: "GPT Image 2.6 Flare", provider: "openrouter", model: "openai/gpt-image-2.6-flare" },
  "bytedance-seed/seedream-4.5": { label: "Seedream 4.5", provider: "openrouter", model: "bytedance-seed/seedream-4.5" },
  "gemini/gemini-nano-banana-2.1": { label: "Nano Banana 2.1", provider: "gemini", model: "gemini-nano-banana-2.1" },
  "openai/gpt-image-2.6-flare": { label: "GPT Image 2.6 Flare", provider: "openai", model: "gpt-image-2.6-flare" },
} as const;
