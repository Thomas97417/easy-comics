"use node";
import { z } from "zod";
import { planSchema } from "../../agent/commands";
import type { AgentRole } from "../../agent/models";

export function allowsImages(role: AgentRole = "general") {
  return role === "general" || role === "illustrator";
}

// A single source for the native response format and the optional dry run.
// Strict providers don't accept oneOf. The literal tool names keep branches disjoint.
export function providerSchema(role?: AgentRole) {
  const { $schema, ...schema } = z.toJSONSchema(planSchema, {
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
      // Gemini's responseSchema uses minimum. Domain validation still requires positive dimensions.
      if (node.exclusiveMinimum === 0) {
        node.minimum = 0;
        delete node.exclusiveMinimum;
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
