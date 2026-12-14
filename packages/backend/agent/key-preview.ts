import type { DirectProvider } from "./models";

const prefixes: Record<DirectProvider, readonly string[]> = {
  gemini: ["AQ.", "AIza"],
  openai: ["sk-proj-", "sk-svcacct-", "sk-admin-", "sk-"],
};

export type ProviderKeyPreview = { prefix: string; suffix: string };
export type ProviderKeyPreviews = Partial<Record<DirectProvider, ProviderKeyPreview | null>>;

export function getProviderKeyPreview(value: string, provider: DirectProvider): ProviderKeyPreview | null {
  const key = value.trim();
  const prefix = prefixes[provider].find((candidate) => key.startsWith(candidate)) ?? "";
  if (key.length - prefix.length < 8) return null;

  return { prefix, suffix: key.slice(-4) };
}

export function formatProviderKeyPreview({ prefix, suffix }: ProviderKeyPreview) {
  return `${prefix}••••••••${suffix}`;
}
