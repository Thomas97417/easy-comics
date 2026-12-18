import { useContext, type ReactElement } from "react";
import {
  ArrowUpLeft,
  Frame,
  ImagePlus,
  Layers,
  MessageSquare,
  Pentagon,
  Plus,
  Scissors,
  Sparkles,
  Type,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { panelFrame } from "@/lib/comic/layer-stack";
import { isFrame } from "@/lib/comic/panels/contents";
import { LayerThumbnail } from "../layer-thumbnail";
import { StudioMenu } from "../studio-controls";
import { CreationContext } from "./creation-dialog";

const actionClass = "h-8 min-w-0 cursor-pointer rounded-lg px-2 text-xs";

function AttachMenu({ editor }: { editor: ComicEditor }) {
  const { layer, layerIndex, protectedLayerIds } = editor;
  if (!layer || layer.locked || editor.panel?.group) return null;
  const targets = layerIndex.layers.filter(isFrame).filter((item) => {
    const parent = layerIndex.byId.get(item.id)?.ancestors.at(-1);
    return (
      item.id !== layer.id &&
      !layerIndex.immovable.has(parent?.panel ? parent.id : item.id) &&
      !item.locked &&
      !item.hidden &&
      !protectedLayerIds.has(item.id) &&
      (!parent?.panel || panelFrame(parent)?.id === item.id)
    );
  });
  if (!targets.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="outline" className={actionClass + " w-full"} />}>
        <Layers /> Placer dans une case
      </DropdownMenuTrigger>
      <StudioMenu align="start" className="max-h-72 max-w-64 overflow-y-auto">
        {targets.map((target, i) => (
          <DropdownMenuItem key={target.id} onClick={() => editor.attachLayer(target.id)}>
            <LayerThumbnail layer={target} />
            <span className="truncate">
              {i + 1} · {target.name}
            </span>
          </DropdownMenuItem>
        ))}
      </StudioMenu>
    </DropdownMenu>
  );
}

export function AddToPanelMenu({ editor, onImport, children }: {
  editor: ComicEditor;
  onImport: (id: string, inside?: boolean) => void;
  children: ReactElement;
}) {
  const open = useContext(CreationContext);
  const { frame, canEditFrame } = editor;
  if (!frame) return null;
  return (
    <DropdownMenu disabled={!canEditFrame}>
      <DropdownMenuTrigger render={children} />
      <StudioMenu align="start">
        <DropdownMenuItem onClick={() => onImport(frame.id, true)}>
          <ImagePlus /> Images
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => editor.addPanelText("bubble")}>
          <MessageSquare /> Bulle
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => editor.addPanelText("text")}>
          <Type /> Texte
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => open("sound")}>
          <Zap /> Onomatopée
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => open("effect")}>
          <Sparkles /> Effets et trames
        </DropdownMenuItem>
      </StudioMenu>
    </DropdownMenu>
  );
}

export function PanelControls({
  editor,
  onImport,
}: {
  editor: ComicEditor;
  onImport: (id: string, inside?: boolean) => void;
}) {
  const open = useContext(CreationContext);
  const { frame, layer, group, panel, canEditFrame } = editor;
  const child = layer && frame && frame.id !== layer.id;
  const members = panel?.group?.layers.slice(1) ?? [];
  if (!frame && !layer) return null;
  return (
    <div className="space-y-2 border-b px-4 py-3 empty:hidden">
      {layer?.kind === "text" && layer.sound && (
        <Button
          variant="secondary"
          disabled={layer.locked}
          className={actionClass + " w-full"}
          onClick={() => open("editSound")}
        >
          <Zap /> Modifier l’onomatopée
        </Button>
      )}
      {layer?.kind === "effect" && (
        <Button
          variant="secondary"
          disabled={layer.locked}
          className={actionClass + " w-full"}
          onClick={() => open("editEffect")}
        >
          <Zap /> Modifier l’effet
        </Button>
      )}
      {child && frame ? (
        <>
          <div className="flex items-center justify-between gap-1">
            <Button className={actionClass} variant="outline" onClick={() => editor.selectLayer(frame.id)}>
              <ArrowUpLeft /> Voir la case
            </Button>
            <Button
              variant="ghost"
              className={actionClass}
              disabled={layer.locked}
              onClick={() => editor.moveLayerOut(layer.id)}
            >
              Sortir de la case
            </Button>
          </div>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Glissez le bord de la case pour tout déplacer. Échap resélectionne la case.
          </p>
          <label className="flex cursor-pointer items-center gap-2 py-1 text-xs">
            <Checkbox
              disabled={layer.locked}
              checked={!!layer.overflow}
              onCheckedChange={(overflow) => editor.updateLayer(layer.id, { overflow })}
            />
            Autoriser le débordement
          </label>
        </>
      ) : frame ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Button disabled={!canEditFrame} className={actionClass} variant="outline" onClick={() => open("shape")}>
              <Pentagon /> Forme
            </Button>
            <Button disabled={!canEditFrame} className={actionClass} variant="outline" onClick={() => open("cut")}>
              <Scissors /> Découper
            </Button>
          </div>
          <AddToPanelMenu editor={editor} onImport={onImport}>
            <Button className={actionClass + " w-full"} variant="secondary">
              <Plus /> Ajouter dans la case
            </Button>
          </AddToPanelMenu>
          {group && (
            <Button
              variant="outline"
              className={actionClass + " w-full"}
              onClick={() => editor.selectLayer(frame.id)}
            >
              <Frame /> Modifier le cadre
            </Button>
          )}
          {members.length ? (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Glissez la case pour tout déplacer. Double-cliquez pour choisir un élément, ou ouvrez la liste des calques au-dessus de la case.
            </p>
          ) : (
            <AttachMenu editor={editor} />
          )}
        </>
      ) : (
        <AttachMenu editor={editor} />
      )}
    </div>
  );
}
