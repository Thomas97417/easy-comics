import { maxComicTitleLength } from "@my-better-t-app/backend/comic-file";
import { Check, Library, Plus } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { OwnedSeries } from "@/lib/comic/cloud";

export type SeriesOption = Pick<OwnedSeries, "_id" | "title" | "chapterCount">;

type Props = {
  options: SeriesOption[];
  selected?: SeriesOption;
  select: (series: SeriesOption) => void;
  creating: boolean;
  onCreateChange: (create: boolean) => void;
  title: string;
  onTitleChange: (title: string) => void;
  disabled: boolean;
  loading: boolean;
  loadMore?: () => void;
};

export function SeriesChoice({ options, selected, select, creating, onCreateChange,
  title, onTitleChange, disabled, loading, loadMore }: Props) {
  const field = useId();
  return (
    <Tabs value={creating ? "new" : "existing"} onValueChange={value => onCreateChange(value === "new")} className="gap-3">
      <TabsList aria-label="Destination du projet" className="w-full rounded-lg">
        <TabsTrigger value="existing" disabled={disabled} className="cursor-pointer rounded-md">
          <Library className="max-[380px]:hidden" /> Série existante
        </TabsTrigger>
        <TabsTrigger value="new" disabled={disabled} className="cursor-pointer rounded-md">
          <Plus className="max-[380px]:hidden" /> Créer une série
        </TabsTrigger>
      </TabsList>
      <TabsContent value="existing" className="studio-scroll-area max-h-52 space-y-1 overflow-y-auto overscroll-contain">
        {options.map(item => (
          <Button key={item._id} type="button" variant="ghost" disabled={disabled} aria-pressed={selected?._id === item._id}
            className="h-auto w-full cursor-pointer justify-start gap-2 rounded-lg border border-transparent px-3 py-2.5 text-left aria-pressed:border-primary/40 aria-pressed:bg-accent"
            onClick={() => select(item)}>
            <span className="min-w-0 flex-1 truncate font-semibold" title={item.title}>{item.title}</span>
            <span className="text-xs text-muted-foreground">Chapitre {item.chapterCount + 1}</span>
            <Check aria-hidden className={selected?._id === item._id ? "text-primary" : "invisible"} />
          </Button>
        ))}
        {loading ? <p role="status" className="p-3 text-center text-muted-foreground">Chargement des séries…</p> :
          loadMore ? <Button type="button" disabled={disabled} variant="ghost" className="w-full cursor-pointer rounded-md text-primary"
            onClick={loadMore}>Plus de séries</Button> :
          !options.length && <p className="p-3 text-center text-muted-foreground">Aucune série de ce format sur ton compte.</p>}
      </TabsContent>
      <TabsContent value="new" className="space-y-2">
        <Label htmlFor={field}>Titre de la série</Label>
        <Input id={field} required={creating} value={title} onChange={event => onTitleChange(event.target.value)}
          disabled={disabled || !creating} className="h-10 rounded-md" maxLength={maxComicTitleLength} placeholder="Donne un titre à ta série" />
      </TabsContent>
    </Tabs>
  );
}
