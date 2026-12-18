import { useId, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { isImageCommand } from "@my-better-t-app/backend/agent/commands";
import { frameKey } from "@my-better-t-app/backend/agent/review";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { StoryboardPage, StoryboardSection } from "@/lib/comic/agent/storyboard";
import { sectionKeys, sectionName, storyboardItems } from "@/lib/comic/agent/storyboard-content";
import type { PlanReview } from "./use-plan-review";
import type { StoryboardDraft } from "./use-storyboard-draft";

type Props = {
  page: StoryboardPage;
  section?: StoryboardSection;
  review: PlanReview;
  draft?: StoryboardDraft;
  estimate?: (count: number) => ReactNode;
  back: () => void;
};

function Inclusion({ label, checked, partial, onChange }: {
  label: string; checked: boolean; partial: boolean; onChange: (include: boolean) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex w-fit cursor-pointer items-center gap-2 py-1 text-[13px] font-medium">
      <Checkbox id={id} aria-label={label} className="rounded" checked={checked} indeterminate={partial} onCheckedChange={onChange} />
      {label}
    </label>
  );
}

export function StoryboardEditor({ page, section, review, draft, estimate, back }: Props) {
  // Stage both the text and selection. Cancelling must not change the live canvas.
  const [selection, setSelection] = useState(review);
  const [changes, setChanges] = useState<Record<number, string>>({});
  const { nameIndex } = page;
  const keys = section ? sectionKeys(section, review.keys) : nameIndex !== undefined ? [String(nameIndex)] : [];
  const frame = section?.frameId && frameKey(section.frameId);
  const group = section?.groupIndex;
  const items = storyboardItems(section?.steps ?? []);
  const included = (index: number) => !selection.excluded.includes(String(index));
  const name = nameIndex === undefined ? page.name : changes[nameIndex] ?? draft?.changes[nameIndex] ?? page.name;
  const invalid = Object.entries(changes).some(([index, value]) => included(Number(index)) && !value.trim());
  const several = page.sections.length > 1 || review.keys.length > keys.length;
  const title = section ? sectionName(section) : page.name;

  function choose(label: string, ids: string[]) {
    const count = ids.filter((id) => !selection.excluded.includes(id)).length;
    return (
      <Inclusion label={label} checked={count === ids.length} partial={count > 0 && count < ids.length}
        onChange={(include) => {
          if (review.edit) setSelection(review.edit.preview(selection.choose(ids, include)));
        }}
      />
    );
  }

  function save() {
    if (invalid) return;
    for (const [key, value] of Object.entries(changes)) {
      const index = Number(key);
      if (!included(index) || !value.trim()) continue;
      if (index === nameIndex) draft?.rename(page, value.trim());
      else draft?.edit(index, value.trim());
    }
    if (selection.excluded !== review.excluded) review.edit?.save(selection.excluded);
    back();
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="studio-scroll-area space-y-4 overflow-y-auto overscroll-contain p-4 wrap-anywhere sm:p-6">
        <h3 className="text-base font-semibold">Modifier · {title}</h3>
        {keys.length > 0 && (!items.length || (several && keys.length > 1)) &&
          choose("Inclure " + (section?.number ? "la case " + section.number : title), keys)}
        {items.map(({ command, index, label, value, target }) => {
          const image = isImageCommand(command);
          const content = changes[index] ?? draft?.changes[index] ?? value;
          return (
            <div key={index} className="space-y-1.5">
              {choose(label + (target ? " · " + target : ""), [String(index)])}
              {included(index) && content !== undefined && (draft ? (
                <Textarea
                  rows={image ? 5 : 2}
                  maxLength={image ? 3000 : 1200}
                  aria-label={image ? "Prompt · " + label : label}
                  aria-invalid={!content.trim()}
                  value={content}
                  onChange={(event) => setChanges({ ...changes, [index]: event.target.value })}
                  className="bg-background text-sm leading-relaxed"
                />
              ) : <p className="line-clamp-3 pl-6 text-sm text-muted-foreground">{content}</p>)}
            </div>
          );
        })}
        {(page.size || frame || group !== undefined || nameIndex !== undefined || several) && (
          <details className="group space-y-3">
            <summary className="flex w-fit cursor-pointer list-none items-center gap-1 py-1 text-xs font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 group-open:rotate-90" aria-hidden="true" />
              Options de la planche
            </summary>
            {draft && nameIndex !== undefined && (
              <label className="block space-y-1.5 text-xs font-medium">
                <span>Nom de la planche</span>
                <Input value={name} maxLength={100} className="rounded-md" aria-invalid={!name.trim()}
                  onChange={(event) => setChanges({ ...changes, [nameIndex]: event.target.value })} />
              </label>
            )}
            {page.size && <p className="text-xs text-muted-foreground">
              {[page.size.width + " × " + page.size.height + " px", ...page.layouts].join(" · ")}
            </p>}
            {keys.length > 1 && frame && keys.includes(frame) && choose("Créer le cadre", [frame])}
            {keys.length > 1 && group !== undefined && choose("Regrouper les calques", [String(group)])}
            {several && choose("Inclure toute la proposition", review.keys)}
          </details>
        )}
        {invalid && <p role="alert" className="text-xs text-destructive">Complétez les champs vides ou retirez les éléments concernés.</p>}
        {!selection.count && <p role="status" className="text-xs text-muted-foreground">Aucun élément retenu. Vous pourrez rétablir vos choix ou écarter la proposition.</p>}
      </div>
      <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
        {estimate?.(selection.plan.commands.filter(isImageCommand).length)}
        <div className="ml-auto flex gap-2">
          <Button type="button" variant="ghost" className="rounded-md" onClick={back}>Annuler</Button>
          <Button type="button" variant="brand" className="rounded-md font-semibold" disabled={invalid} onClick={save}>Enregistrer</Button>
        </div>
      </footer>
    </div>
  );
}
