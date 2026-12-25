import { ArrowDown, ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { rightToLeft } from "@/lib/comic/spreads";

type Props = { editor: ComicEditor };

const directions = [
  { id: "ltr", label: "Gauche à droite", Icon: ArrowRight },
  { id: "rtl", label: "Droite à gauche", Icon: ArrowLeft },
] as const;

export function ReadingSettings({ editor }: Props) {
  const { comic } = editor;
  if (comic.webtoon) return (
    <div className="flex items-center gap-2 text-xs font-medium">
      <ArrowDown className="size-4 text-primary" /> Haut en bas · Webtoon
    </div>
  );
  const current = directions[rightToLeft(comic) ? 1 : 0];
  return (
    <>
      <Select value={current.id} onValueChange={readingDirection => {
        if (readingDirection && readingDirection !== current.id) editor.setReading({ readingDirection });
      }}>
        <SelectTrigger aria-label="Sens de lecture du projet" className="w-full cursor-pointer rounded-md bg-muted">
          <SelectValue><current.Icon /> {current.label}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} className="rounded-lg p-1">
          {directions.map(({ id, label, Icon }) => (
            <SelectItem key={id} value={id} className="cursor-pointer rounded-md"><Icon /> {label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <label className="flex cursor-pointer items-center justify-between gap-2 whitespace-nowrap">
        <Switch checked={!!comic.firstPageAlone} onCheckedChange={firstPageAlone => editor.setReading({ firstPageAlone })} />
        Première page seule
      </label>
    </>
  );
}

export function ProjectSettings({ editor }: Props) {
  const { comic } = editor;
  return (
    <DialogContent className="gap-5 rounded-xl p-5 sm:max-w-sm">
      <DialogTitle className="flex items-center gap-2"><BookOpen className="size-4" /> Paramètres du projet</DialogTitle>
      <section className="grid gap-3">
        <h3 className="font-semibold">Sens de lecture</h3>
        <ReadingSettings editor={editor} />
      </section>
      <DialogDescription className="text-xs leading-relaxed">
        {comic.webtoon ? "Les séquences d’un webtoon se lisent en continu, de haut en bas." :
          "Le sens de lecture détermine la disposition des pages et la navigation dans l’aperçu. La numérotation reste inchangée."}
        {!comic.webtoon && (comic.firstPageAlone
          ? " La première page reste en couverture, puis les pages 2 et 3 se font face."
          : " Les pages 1 et 2 se font face, puis les pages 3 et 4.")}
      </DialogDescription>
    </DialogContent>
  );
}
