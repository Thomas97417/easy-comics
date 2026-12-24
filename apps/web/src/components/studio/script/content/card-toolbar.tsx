import type { Editor } from "@tiptap/core";
import { Bold, Italic, List, ListOrdered, RemoveFormatting, Strikethrough, Underline } from "lucide-react";
import { IconButton } from "../../studio-controls";

const tools = [
  { name: "bold", label: "Gras", shortcut: "Ctrl/⌘ + B", Icon: Bold, run: (e: Editor) => e.commands.toggleBold() },
  { name: "italic", label: "Italique", shortcut: "Ctrl/⌘ + I", Icon: Italic, run: (e: Editor) => e.commands.toggleItalic() },
  { name: "underline", label: "Souligné", shortcut: "Ctrl/⌘ + U", Icon: Underline, run: (e: Editor) => e.commands.toggleUnderline() },
  { name: "strike", label: "Barré", shortcut: "Ctrl/⌘ + Maj + S", Icon: Strikethrough, run: (e: Editor) => e.commands.toggleStrike() },
  { name: "bulletList", label: "Liste à puces", shortcut: "Ctrl/⌘ + Maj + 8", Icon: List, run: (e: Editor) => e.commands.toggleBulletList() },
  { name: "orderedList", label: "Liste numérotée", shortcut: "Ctrl/⌘ + Maj + 7", Icon: ListOrdered, run: (e: Editor) => e.commands.toggleOrderedList() },
];

export function CardToolbar({ editor, commit }: { editor: Editor; commit: () => void }) {
  function apply(command: (e: Editor) => void) {
    editor.view.focus();
    command(editor);
    commit();
  }
  return (
    <div role="group" aria-label="Mise en forme du contenu"
      className="flex flex-wrap items-center gap-0.5 border-b border-border/70 px-1.5 py-1">
      {tools.map(({ name, label, shortcut, Icon, run }) => (
        <IconButton key={name} size="icon-sm" label={label} title={`${label} · ${shortcut}`}
          className={name === "bulletList" ? "ml-1.5" : undefined}
          aria-pressed={editor.isActive(name)} onMouseDown={event => event.preventDefault()} onClick={() => apply(run)}>
          <Icon />
        </IconButton>
      ))}
      <IconButton size="icon-sm" className="ml-auto" label="Effacer la mise en forme"
        onMouseDown={event => event.preventDefault()}
        onClick={() => apply(e => e.chain().unsetAllMarks().clearNodes().run())}>
        <RemoveFormatting />
      </IconButton>
    </div>
  );
}
