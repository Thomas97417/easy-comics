"use node";
import { z } from "zod";
import { planSchema } from "../../agent/commands";
import { webtoonWidth } from "../../comic-file";
import { construction } from "../../agent/composition";
import type { AgentRole } from "../../agent/models";
import { maxNarrativePreviews, maxNarrativeSummary } from "../../agent/narrative";

const noteSchema = z.strictObject({
  page: z.number().int().min(1).max(100),
  summary: z.string().max(maxNarrativeSummary),
});
const withMemory = planSchema.extend({ memory: z.array(noteSchema).max(maxNarrativePreviews) });

// Keep continuity notes out of editable commands, conversation history and dry runs.
export function separateMemory(response: unknown) {
  if (!response || typeof response !== "object" || !("memory" in response)) return { content: response, notes: [] };
  const { memory, ...content } = response;
  const notes = Array.isArray(memory) ? memory.slice(0, maxNarrativePreviews).flatMap((note) => {
    const parsed = noteSchema.safeParse(note);
    return parsed.success ? [parsed.data] : [];
  }) : [];
  return { content, notes };
}

export function allowsImages(role: AgentRole = "general") {
  return role === "general" || role === "illustrator";
}

// A single source for the native response format and the optional dry run.
// Strict providers don't accept oneOf. The literal tool names keep branches disjoint.
export type Phase = "artwork" | "lettering";
export function providerSchema(role?: AgentRole, remember = false, phase?: Phase, webtoon = false) {
  const { $schema, ...schema } = z.toJSONSchema(remember ? withMemory : planSchema, {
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
          if (phase && typeof tool === "string" && (phase === "artwork") !== construction.has(tool)) return false;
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
