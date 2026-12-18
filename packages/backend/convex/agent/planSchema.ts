"use node";
import { z } from "zod";
import { planSchema } from "../../agent/commands";
import { maxConversationTitle, type AgentRole } from "../../agent/models";
import { maxNarrativePreviews, maxNarrativeSummary } from "../../agent/narrative";

const noteSchema = z.strictObject({
  page: z.number().int().min(1).max(100),
  summary: z.string().max(maxNarrativeSummary),
});
const withMemory = planSchema.extend({ memory: z.array(noteSchema).max(maxNarrativePreviews) });

// Keep metadata out of editable commands, conversation history and dry runs.
export function separateMetadata(response: unknown) {
  if (!response || typeof response !== "object" || Array.isArray(response)) return { content: response, notes: [] };
  const { memory, conversationTitle, ...content } = response as Record<string, unknown>;
  const title = typeof conversationTitle === "string" ? conversationTitle.replace(/\s+/g, " ").trim() : "";
  const notes = Array.isArray(memory) ? memory.slice(0, maxNarrativePreviews).flatMap((note) => {
    const parsed = noteSchema.safeParse(note);
    return parsed.success ? [parsed.data] : [];
  }) : [];
  return { content, notes, title: title && title.length <= maxConversationTitle ? title : undefined };
}

export function allowsImages(role: AgentRole = "general") {
  return role === "general" || role === "illustrator";
}

// A single source for the native response format and the optional dry run.
// Strict providers don't accept oneOf. The literal tool names keep branches disjoint.
export function providerSchema(role?: AgentRole, remember = false, suggestTitle = false) {
  const base = remember ? withMemory : planSchema;
  const output = suggestTitle ? base.extend({ conversationTitle: z.string().max(maxConversationTitle) }) : base;
  const { $schema, ...schema } = z.toJSONSchema(output, {
    target: "draft-7",
    override({ jsonSchema: node }) {
      if (node.oneOf) {
        node.anyOf = node.oneOf.filter((option) => {
          const field = option.properties?.tool;
          const tool = typeof field === "object" ? field.enum?.[0] : undefined;
          return allowsImages(role) || (tool !== "generateImage" && tool !== "editImage");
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
