"use node";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { ConvexError } from "convex/values";
import type { AgentProvider } from "../../agent/models";

function key(owner: string, provider: AgentProvider) {
  const secret = process.env.AGENT_ENCRYPTION_KEY || process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new ConvexError("Le chiffrement de l’agent n’est pas configuré.");
  return Buffer.from(hkdfSync("sha256", secret, owner, `easy-comics/${provider}/v1`, 32));
}

export function seal(owner: string, value: string, provider: AgentProvider = "openrouter") {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(owner, provider), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

export function unseal(owner: string, sealed: string, provider: AgentProvider = "openrouter") {
  const bytes = Buffer.from(sealed, "base64");
  const cipher = createDecipheriv("aes-256-gcm", key(owner, provider), bytes.subarray(0, 12));
  cipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString("utf8");
}
