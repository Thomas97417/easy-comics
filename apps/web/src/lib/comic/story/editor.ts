import { Editor, type JSONContent } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import StarterKit from "@tiptap/starter-kit";
import { cardBodySchema, cardText, maxCardText, type CardBody } from "@my-better-t-app/backend/story-content";

// Les anciens textes restent littéraux, même quand ils contiennent du HTML ou du Markdown.
export function editorDocument(body: CardBody): JSONContent {
  if (typeof body !== "string") return body;
  return {
    type: "doc",
    content: body.split(/\r?\n/).map(text => ({
      type: "paragraph",
      content: text ? [{ type: "text", text }] : [],
    })),
  };
}

export function editorBody(editor: Editor): CardBody {
  const body = cardBodySchema.parse(editor.getJSON());
  if (typeof body === "string") return body;
  const plain = body.content.every(block => block.type === "paragraph" &&
    !block.content?.some(part => part.type === "hardBreak" || part.marks?.length));
  return plain ? cardText(body) : body;
}

type Options = {
  element: HTMLElement;
  value: CardBody;
  refresh: () => void;
  change: () => void;
  blur: () => void;
  warn: (message: string) => void;
};

export function createCardEditor({ element, value, refresh, change, blur, warn }: Options) {
  const editor = new Editor({
    element,
    extensions: [StarterKit.configure({
      heading: false, blockquote: false, horizontalRule: false, code: false, codeBlock: false, link: false,
      trailingNode: false, dropcursor: false, gapcursor: false,
    })],
    content: editorDocument(value),
    enablePasteRules: false,
    editorProps: {
      attributes: { role: "textbox", "aria-label": "Déroulé de la carte", "aria-multiline": "true", spellcheck: "true" },
    },
    onUpdate: change,
    onBlur: blur,
    onTransaction: refresh,
  });
  editor.registerPlugin(new Plugin({
    filterTransaction(tr) {
      if (!tr.docChanged) return true;
      const length = tr.doc.textBetween(0, tr.doc.content.size, "\n", "\n").length;
      const error = length > maxCardText ? "Le contenu est limité à 6 000 caractères." :
        !cardBodySchema.safeParse(tr.doc.toJSON()).success ? "Cette mise en forme est trop complexe pour la carte." : "";
      warn(error);
      return !error;
    },
  }));
  return editor;
}
