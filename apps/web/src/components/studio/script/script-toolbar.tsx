import { Redo2, Search, Undo2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { ScriptFilter } from "@/lib/comic/script";
import { IconButton } from "../studio-controls";

const types = [
  { id: "all", label: "Tout afficher" },
  { id: "scenario", label: "Scénario seul" },
  { id: "bubble", label: "Dialogues" },
  { id: "text", label: "Textes" },
  { id: "sound", label: "Onomatopées" },
] as const;

export function ScriptToolbar({ editor, filter, onFilter, count }: {
  count: number;
  editor: ComicEditor;
  filter: ScriptFilter;
  onFilter: (filter: ScriptFilter) => void;
}) {
  return (
    <div className="flex items-center gap-2 border-b px-3 py-2 @min-[640px]/script:gap-3 @min-[640px]/script:px-5">
      {filter.kind !== "scenario" && <span className="hidden text-muted-foreground @min-[768px]/script:block">{count} texte{count > 1 && "s"}</span>}
      <label className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
        <Input type="search" aria-label="Rechercher dans le scénario" placeholder="Rechercher un texte, une page, un personnage…"
          className="rounded-md bg-muted/50 pl-8" value={filter.query}
          onChange={event => onFilter({ ...filter, query: event.currentTarget.value })} />
      </label>
      <Select value={filter.kind} onValueChange={kind => { if (kind) onFilter({ ...filter, kind }); }}>
        <SelectTrigger aria-label="Type de texte" className="w-31 cursor-pointer rounded-md @min-[640px]/script:w-40">
          <SelectValue>{types.find(type => type.id === filter.kind)?.label}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="rounded-lg p-1">
          {types.map(({ id, label }) => (
            <SelectItem key={id} value={id} className="cursor-pointer rounded-md">{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div className="flex gap-0.5">
        <IconButton label="Annuler" disabled={!editor.canUndo} onClick={editor.undo}><Undo2 /></IconButton>
        <IconButton label="Rétablir" disabled={!editor.canRedo} onClick={editor.redo}><Redo2 /></IconButton>
      </div>
    </div>
  );
}
