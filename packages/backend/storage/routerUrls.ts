export const maxSourceLength = 8192;
const origins = new Set(["https://openrouter.ai", "https://us.openrouter.ai", "https://eu.openrouter.ai"]);

function trustedRouterUrl(url: URL) {
  return origins.has(url.origin) && !url.username && !url.password && !url.hash;
}

// Ne transmettre la clé qu'au point de suivi régional de cette tâche.
export function pollingUrl(value: unknown, id: unknown) {
  if (typeof value !== "string" || typeof id !== "string" || !/^[a-zA-Z0-9_-]{1,200}$/.test(id)) return null;
  try {
    const url = new URL(value);
    return trustedRouterUrl(url) && url.pathname === "/api/v1/images/jobs/" + id && !url.search ? url.href : null;
  } catch {
    return null;
  }
}

// L’API documente deux formes de liens, chez OpenRouter et chez son hébergeur.
export function isRouterOutput(source: unknown): source is string {
  if (typeof source !== "string" || source.length > maxSourceLength) return false;
  try {
    const url = new URL(source);
    if (trustedRouterUrl(url)) return /^\/api\/v1\/images\/media\/.+/.test(url.pathname);
    return url.origin === "https://storage.googleapis.com" && !url.username && !url.password && !url.hash &&
      /^\/openrouter-generated-media-[a-z0-9-]+\/v1\/.+/.test(url.pathname) &&
      !!(url.searchParams.get("X-Goog-Signature") || url.searchParams.get("Signature"));
  } catch {
    return false;
  }
}
