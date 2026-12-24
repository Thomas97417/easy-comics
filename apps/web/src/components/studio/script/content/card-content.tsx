import { Fragment, memo, type ReactNode } from "react";
import type { CardBlock, CardBody } from "@my-better-t-app/backend/story-content";

const tags = { bold: "strong", italic: "em", underline: "u", strike: "s" } as const;

function blocks(content: CardBlock[], compact: boolean): ReactNode {
  return content.map((block, index) => {
    if (block.type === "paragraph") {
      const text = block.content?.map((part, i) => {
        if (part.type === "hardBreak") return <br key={i} />;
        let run: ReactNode = part.text;
        for (const mark of part.marks ?? []) {
          const Tag = tags[mark.type];
          run = <Tag>{run}</Tag>;
        }
        return <Fragment key={i}>{run}</Fragment>;
      });
      return compact ? <Fragment key={index}>{index > 0 && "\n"}{text}</Fragment>
        : <p key={index}>{text ?? <br />}</p>;
    }
    const ordered = block.type === "orderedList";
    const start = block.attrs?.start ?? 1;
    // Dans le bouton de la carte, le texte doit rester en ligne pour respecter le nombre de lignes visible.
    if (compact) return <Fragment key={index}>{block.content.map((item, i) => (
      <Fragment key={i}>{(i > 0 || index > 0) && "\n"}{ordered ? `${start + i}. ` : "• "}{blocks(item.content, true)}</Fragment>
    ))}</Fragment>;
    const items = block.content.map((item, i) => <li key={i}>{blocks(item.content, false)}</li>);
    return ordered ? <ol key={index} start={start} className="list-decimal pl-5">{items}</ol>
      : <ul key={index} className="list-disc pl-5">{items}</ul>;
  });
}

export const CardContent = memo(function CardContent({ body, compact = false }: { body: CardBody; compact?: boolean }) {
  return typeof body === "string" ? body : blocks(body.content, compact);
});
