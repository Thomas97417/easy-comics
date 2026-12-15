"use node";

import { ConvexError, v } from "convex/values";
import { z } from "zod";
import { maxDictationBytes, type DictationFormat } from "../../agent/dictation";
import { providerNames, type AgentProvider } from "../../agent/models";
import { internal } from "../_generated/api";
import { action } from "../_generated/server";
import { agentProvider } from "./tables";
import { unseal } from "./vault";

const transcript = z.object({ text: z.string() });
const interaction = z.object({
  steps: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
  })),
});

function readText(provider: AgentProvider, data: unknown) {
  if (provider !== "gemini") return transcript.parse(data).text;
  return interaction.parse(data).steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function requestTranscript(provider: AgentProvider, key: string, audio: ArrayBuffer, format: DictationFormat) {
  const signal = AbortSignal.timeout(60_000);
  if (provider === "gemini") {
    return fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key, "Api-Revision": "2026-05-20" },
      signal,
      body: JSON.stringify({
        model: "gemini-transcribe-1",
        store: false,
        input: [{
          type: "audio",
          mime_type: format === "mp4" ? "audio/m4a" : "audio/" + format,
          data: Buffer.from(audio).toString("base64"),
        }],
      }),
    });
  }

  const router = provider === "openrouter";
  const body = new FormData();
  body.set("model", router ? "openai/whisper-large-v3-turbo" : "gpt-transcribe");
  body.set("file", new Blob([audio], { type: "audio/" + format }), "dictee." + format);
  const base = router ? "https://openrouter.ai/api/v1" : "https://api.openai.com/v1";
  return fetch(base + "/audio/transcriptions", {
    method: "POST", headers: { Authorization: "Bearer " + key }, body, signal,
  });
}

export const transcribe = action({
  args: {
    provider: agentProvider,
    audio: v.bytes(),
    format: v.union(v.literal("webm"), v.literal("mp4"), v.literal("ogg")),
  },
  returns: v.string(),
  handler: async (ctx, { provider, audio, format }): Promise<string> => {
    if (!audio.byteLength || audio.byteLength > maxDictationBytes) {
      throw new ConvexError("Enregistrement vide ou trop volumineux.");
    }
    const { ownerId, sealed } = await ctx.runMutation(internal.agent.keys.forDictation, { provider });
    const name = providerNames[provider];
    try {
      const key = unseal(ownerId, sealed, provider);
      const response = await requestTranscript(provider, key, audio, format);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403)
          throw new ConvexError("Vérifiez votre connexion et les droits de transcription chez " + name + ".");
        if (response.status === 402 || response.status === 429)
          throw new ConvexError("Vérifiez vos crédits et votre quota de dictée chez " + name + ".");
        throw new ConvexError(name + " a refusé la dictée (" + response.status + ").");
      }
      const text = readText(provider, await response.json()).trim();
      if (!text) throw new ConvexError("Aucune parole détectée. Réessayez en parlant plus près du micro.");
      return text;
    } catch (error) {
      if (error instanceof ConvexError) throw error;
      throw new ConvexError("Transcription indisponible chez " + name + ". Réessayez dans un instant.");
    }
  },
});
