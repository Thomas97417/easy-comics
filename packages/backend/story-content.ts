import { z } from "zod";

export const maxCardText = 6000;
const marks = z.array(z.strictObject({ type: z.enum(["bold", "italic", "underline", "strike"]) })).max(4);
const paragraph = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(z.discriminatedUnion("type", [
    z.strictObject({ type: z.literal("text"), text: z.string().min(1), marks: marks.optional() }),
    z.strictObject({ type: z.literal("hardBreak"), marks: marks.optional() }),
  ])).optional(),
});

const listAttrs = z.strictObject({ start: z.number().int(), type: z.enum(["1", "a", "A", "i", "I"]).nullable() });
type Paragraph = z.infer<typeof paragraph>;
export type CardBlock = Paragraph | {
  type: "bulletList" | "orderedList";
  attrs?: z.infer<typeof listAttrs>;
  content: { type: "listItem"; content: CardBlock[] }[];
};

// Limiter aussi la profondeur lors de l’import d’une archive.
function block(depth: number): z.ZodType<CardBlock> {
  if (!depth) return paragraph;
  const item = z.strictObject({
    type: z.literal("listItem"),
    content: z.array(block(depth - 1)).refine(children => children[0]?.type === "paragraph"),
  });
  return z.union([paragraph, z.strictObject({
    type: z.enum(["bulletList", "orderedList"]), attrs: listAttrs.optional(), content: z.array(item).min(1),
  })]);
}

const document = z.strictObject({ type: z.literal("doc"), content: z.array(block(8)).min(1) });
export type CardBody = string | z.infer<typeof document>;

export function cardText(body: CardBody, markers = true): string {
  if (typeof body === "string") return body;
  function lines(blocks: CardBlock[], depth: number): string {
    return blocks.map(node => {
      if (node.type === "paragraph")
        return node.content?.map(part => part.type === "text" ? part.text : "\n").join("") ?? "";
      return node.content.map((item, index) => {
        const marker = node.type === "bulletList" ? "•" : `${(node.attrs?.start ?? 1) + index}.`;
        return (markers ? "  ".repeat(depth) + marker + " " : "") + lines(item.content, depth + 1);
      }).join("\n");
    }).join("\n");
  }
  return lines(body.content, 0);
}

export const cardBodySchema = z.union([
  z.string().max(maxCardText),
  document.refine(doc => cardText(doc, false).length <= maxCardText),
]);
