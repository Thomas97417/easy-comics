"use node";
import { z } from "zod";
import { planSchema } from "../../agent/commands";
import { webtoonWidth } from "../../comic-file";
import { construction } from "../../agent/composition";
import { maxConversationTitle } from "../../agent/models";
import { maxNarrativePreviews, maxNarrativeSummary } from "../../agent/narrative";
import { ProviderError } from "./generation";

const noteSchema = z.strictObject({
  page: z.number().int().min(1).max(100),
  summary: z.string().max(maxNarrativeSummary),
});
const withMemory = planSchema.extend({ memory: z.array(noteSchema).max(maxNarrativePreviews) });
const noteLength = 280;

export function publicCreativeNote(value: unknown) {
  if (typeof value !== "string") return;
  const text = value.replace(/\s+/gu, " ").trim();
  if (text && text.length <= noteLength && !/[{}`]/u.test(text)) return text;
}

// Keep metadata out of editable commands, conversation history and dry runs.
export function separateMetadata(response: unknown) {
  if (!response || typeof response !== "object" || Array.isArray(response)) return { content: response, notes: [] };
  const { memory, conversationTitle, creativeNote, ...content } = response as Record<string, unknown>;
  const title = typeof conversationTitle === "string" ? conversationTitle.replace(/\s+/g, " ").trim() : "";
  const notes = Array.isArray(memory) ? memory.slice(0, maxNarrativePreviews).flatMap((note) => {
    const parsed = noteSchema.safeParse(note);
    return parsed.success ? [parsed.data] : [];
  }) : [];
  return { content, notes, title: title && title.length <= maxConversationTitle ? title : undefined,
    creativeNote: publicCreativeNote(creativeNote) };
}

const nextStepSchema = z.enum(["finish", "continue", "lettering", "graphics", "effects", "sounds"]);
export type NextStep = z.infer<typeof nextStepSchema>;
export type Phase = Extract<NextStep, "continue" | "lettering">;
export type GraphicReview = Exclude<NextStep, Phase | "finish">;
export const graphicTools: Record<GraphicReview, readonly string[]> = {
  graphics: ["addSound", "addEffect"], sounds: ["addSound"], effects: ["addEffect"],
};

// A decision belongs to this model call only. Never persist or replay it as part of a plan.
export function readDecision(response: unknown): { nextStep: NextStep; content: unknown } {
  if (!response || typeof response !== "object" || !("nextStep" in response)) return { nextStep: "finish", content: response };
  const { nextStep, ...content } = response;
  const parsed = nextStepSchema.safeParse(nextStep ?? "finish");
  if (!parsed.success) throw new ProviderError("L’agent a proposé une étape inconnue.");
  return { nextStep: parsed.data, content };
}

// A single source for the native response format and the optional dry run.
// Strict providers don't accept oneOf. The literal tool names keep branches disjoint.
export function providerSchema({ remember, suggestTitle, phase, webtoon, decide }: {
  decide?: boolean;
  remember?: boolean;
  suggestTitle?: boolean;
  phase?: Phase | GraphicReview;
  webtoon?: boolean;
}) {
  const base = remember ? withMemory : planSchema;
  const titled = suggestTitle ? base.extend({ conversationTitle: z.string().max(maxConversationTitle) }) : base;
  // Decide on a continuation before writing a potentially long command list.
  const { message, ...fields } = titled.shape;
  const output = decide || (phase && phase in graphicTools) ? z.strictObject({
    creativeNote: z.string().max(noteLength).optional(), message,
    ...(decide && { nextStep: nextStepSchema }), ...fields,
  }) : titled;
  const { $schema, ...schema } = z.toJSONSchema(output, {
    target: "draft-7",
    override({ jsonSchema: node }) {
      if (node.oneOf) {
        node.anyOf = node.oneOf.filter((option) => {
          const field = option.properties?.tool;
          const tool = typeof field === "object" ? field.enum?.[0] : undefined;
          if (tool === "createPage" || tool === "updatePage") {
            const page = tool === "updatePage" ? option.properties?.patch : option;
            const fields = typeof page === "object" && page.properties;
            if (fields && !webtoon) {
              delete fields.gapAfter;
              delete fields.cover;
              delete fields.coverOffset;
              fields.height = { type: "integer", minimum: 200, maximum: 4000 };
            } else if (fields && tool === "updatePage") delete fields.width;
            else if (fields) fields.width = { type: "integer", enum: [webtoonWidth] };
          }
          if (!phase || phase === "continue" || typeof tool !== "string") return true;
          return phase === "lettering" ? !construction.has(tool) : graphicTools[phase].includes(tool);
        });
        delete node.oneOf;
      }
      if (typeof node.const === "string") {
        node.enum = [node.const];
        delete node.const;
      }
      // A nullable type alone doesn't allow null through a non-nullable enum.
      if (node.properties) {
        for (const [name, field] of Object.entries(node.properties)) {
          if (typeof field === "object" && field.enum && !node.required?.includes(name)) {
            node.properties[name] = { anyOf: [field, { type: "null" }] };
          }
        }
      }
    },
  });
  return schema;
}
