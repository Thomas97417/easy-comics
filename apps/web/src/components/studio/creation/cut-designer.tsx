import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import type { FrameLayer } from "@/lib/comic/model";
import { extendCut, relatedCut, type CutLine } from "@/lib/comic/panels/cut-guides";
import { editCut, removeCut } from "@/lib/comic/panels/cut-stops";
import { cutPolygons, cuts, rectangle } from "@/lib/comic/panels/geometry";
import { useImagePlacement } from "../use-image-placement";
import type { DesignerProps } from "./creation-dialog";
import { CutEditor } from "./cut-editor";
import { Control, Designer, tileClass } from "./designer-controls";
import { PanelPreview, pointList } from "./panel-preview";

export function CutDesigner({ editor, frame, close }: DesignerProps & { frame: FrameLayer }) {
  const [lines, setLines] = useState<CutLine[]>([cuts[0]]);
  const [active, setActive] = useState(0);
  const [guides, setGuides] = useState(true);
  const [groupAfterCut, setGroupAfterCut] = useState(true);
  const [gap, setGap] = useState(Math.min(16, Math.round(frame.width * 0.04)));
  const placement = useImagePlacement(frame.kind === "image" ? frame : undefined);
  const loading = frame.kind === "image" && !placement;
  const selected = lines[active];
  // Use the visible spans even when a handle is still inside a wide gutter.
  const plan = lines.map((line) => ({ ...extendCut(line), gap }));
  const parts = cutPolygons(frame, plan);
  const valid = parts.length > 1;

  function change(next: CutLine[], index: number) {
    setLines(next);
    setActive(index);
  }

  function add(perpendicular: boolean) {
    const line = selected ? relatedCut(selected, frame, parts, perpendicular) : cuts[0];
    change([...lines, line], lines.length);
  }

  function remove() {
    change(removeCut(lines, active), Math.max(0, active - 1));
  }

  function apply() {
    if (!valid || loading || !editor.canEditFrame) return;
    editor.cutPanel(plan, placement, groupAfterCut);
    close(true);
  }

  return (
    <Designer
      title="Découper la case"
      hint={
        selected && !valid ? (
          <span role="alert" className="text-destructive">
            Écartez les traits ou réduisez l’espace. Chaque coupe doit diviser au moins une case.
          </span>
        ) : "Ajoutez une coupe avec + ou tracez un trait jusqu’à une autre coupe. Les modèles modifient la coupe sélectionnée."
      }
      action={loading ? "Chargement de l’image…" : valid ? `Découper en ${parts.length} cases` : "Découper"}
      disabled={!valid || loading || !editor.canEditFrame}
      apply={apply}
    >
      <PanelPreview editor={editor} frame={frame} parts={valid ? parts : [frame.polygon ?? rectangle]}>
        <CutEditor lines={lines} active={active} guides={guides} ratio={frame.width / frame.height} change={change} />
      </PanelPreview>
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="font-medium">Coupes</span>
          <div className="flex flex-1 flex-wrap items-center gap-1">
            {lines.map((_, i) => (
              <Button
                key={i}
                variant="outline"
                size="icon-sm"
                className="cursor-pointer rounded-md tabular-nums aria-pressed:border-brand aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                aria-label={`Coupe ${i + 1}`}
                aria-pressed={i === active}
                onClick={() => setActive(i)}
              >
                {i + 1}
              </Button>
            ))}
            <Button
              variant="outline"
              size="icon-sm"
              className="cursor-pointer rounded-md border-dashed border-input hover:border-brand hover:text-primary"
              aria-label="Ajouter une coupe"
              title="Ajouter une coupe"
              disabled={lines.length > 0 && !valid}
              onClick={() => add(false)}
            >
              <Plus />
            </Button>
            {!selected && <span className="text-muted-foreground">Tracez ou choisissez une coupe.</span>}
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            className="cursor-pointer rounded-md hover:text-destructive"
            aria-label="Supprimer la coupe sélectionnée"
            title="Supprimer la coupe sélectionnée"
            disabled={!selected}
            onClick={remove}
          >
            <Trash2 />
          </Button>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {cuts.map(({ name, from, to }) => (
            <button
              type="button"
              className={tileClass}
              key={name}
              onClick={() => setLines(editCut(lines, active, { from, to }))}
              aria-pressed={from === selected?.from && to === selected?.to}
            >
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-7 w-10 rounded-[2px] bg-foreground">
                <polyline points={pointList([from, to])} strokeWidth="10" className="stroke-background" />
              </svg>
              <span className="text-center text-[10px] leading-tight">{name}</span>
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="cursor-pointer rounded-lg" disabled={!valid} onClick={() => add(false)}>
            <Plus /> Parallèle
          </Button>
          <Button variant="outline" className="cursor-pointer rounded-lg" disabled={!valid} onClick={() => add(true)}>
            <Plus /> Perpendiculaire
          </Button>
        </div>
      </div>
      <Control
        label="Espace entre les cases"
        value={gap}
        unit=" px"
        max={Math.max(16, Math.min(120, Math.floor(Math.min(frame.width, frame.height) / 2)))}
        set={setGap}
      />
      <label className="flex cursor-pointer items-center justify-between gap-2 font-medium">
        <span>
          Guides intelligents
          <span className="ml-2 hidden font-normal text-muted-foreground sm:inline">Alt pour tracer librement</span>
        </span>
        <Switch
          aria-label="Guides intelligents"
          aria-description="Maintenez Alt pour tracer librement."
          checked={guides}
          onCheckedChange={setGuides}
        />
      </label>
      <label className="flex cursor-pointer items-center justify-between gap-2 font-medium">
        Grouper les cases après la découpe
        <Switch
          aria-label="Grouper les cases après la découpe"
          checked={groupAfterCut}
          onCheckedChange={setGroupAfterCut}
        />
      </label>
    </Designer>
  );
}
