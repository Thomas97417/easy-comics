import { expect, test } from "bun:test";
import { cardBodySchema, cardText, maxCardText } from "@my-better-t-app/backend/story-content";
import { plotSchema } from "@my-better-t-app/backend/story-plan";
import { newPage } from "../model";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { planContext } from "./context";
import { beatTitle, chapterPlan, planText } from "./plan";
import { patterns, startPattern } from "./templates";

const paragraph = (text, mark = "italic") => ({
  type: "paragraph", content: [{ type: "text", text, marks: [{ type: mark }] }],
});
const body = {
  type: "doc",
  content: [
    paragraph("Deux pistes", "bold"),
    { type: "orderedList", attrs: { start: 2, type: null }, content: [
      { type: "listItem", content: [paragraph("Le quai"), {
        type: "bulletList", content: [{ type: "listItem", content: [paragraph("La clé", "underline")] }],
      }] },
      { type: "listItem", content: [paragraph("La gare", "strike")] },
    ] },
  ],
};

test("les cartes enrichies passent par l’archive, l’export texte et le contexte de l’agent", async () => {
  const page = newPage("Ouverture");
  const plot = startPattern(patterns[0]);
  Object.assign(plot.beats[0], { title: "", body, pageId: page.id });
  const comic = await decodeComicFile(encodeComicFile({ title: "L’enquête", pages: [page], plot }));
  const plan = chapterPlan(comic);
  expect(plotSchema.parse(plan).beats[0].body).toEqual(body);
  expect(beatTitle(plan.beats[0])).toBe("Deux pistes");
  const text = "Deux pistes\n2. Le quai\n  • La clé\n3. La gare";
  expect(cardText(body)).toBe(text);
  expect(planText(plan, comic)).toContain(text);
  expect(planContext(comic, comic.pages[0], undefined, "Revois le scénario de la page 1.").chapter).toContain(text);
});

test("seuls les formats autorisés sont acceptés, avec la même limite que le texte brut", () => {
  const doc = (...content) => ({ type: "doc", content });
  expect(cardBodySchema.parse("<strong>Un exemple</strong>")).toBe("<strong>Un exemple</strong>");
  expect(cardBodySchema.safeParse(doc(paragraph("x".repeat(maxCardText)))).success).toBe(true);
  expect(cardBodySchema.safeParse(doc(paragraph("x".repeat(maxCardText)), { type: "paragraph" })).success).toBe(false);
  expect(cardBodySchema.safeParse(doc(paragraph("texte", "link"))).success).toBe(false);
  expect(cardBodySchema.safeParse(doc({ type: "image", attrs: { src: "url" } })).success).toBe(false);
  expect(cardBodySchema.safeParse(doc({ type: "bulletList", content: [paragraph("texte")] })).success).toBe(false);
});
