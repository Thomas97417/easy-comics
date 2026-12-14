import type { DirectProvider } from "./models";

const prefixes: Record<DirectProvider, readonly string[]> = {
  gemini: ["AQ.", "AIza"],
  openai: ["sk-proj-", "sk-svcacct-", "sk-admin-", "sk-"],
};

export type ProviderKeyPreview = { prefix: string; suffix: string; maskedLength?: number };
export type ProviderKeyPreviews = Partial<Record<DirectProvider, ProviderKeyPreview | null>>;

export function getProviderKeyPreview(value: string, provider: DirectProvider) {
  const key = value.trim();
  const prefix = prefixes[provider].find((candidate) => key.startsWith(candidate)) ?? "";
  const suffixLength = 4;
  const maskedLength = key.length - prefix.length - suffixLength;
  if (maskedLength < 4) return null;

  return { prefix, suffix: key.slice(-suffixLength), maskedLength };
}

export function needsProviderKeyPreview(preview: ProviderKeyPreview | null | undefined) {
  return preview !== null && preview?.maskedLength === undefined;
}
