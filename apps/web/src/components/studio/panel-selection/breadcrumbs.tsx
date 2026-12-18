import { ChevronRight, FileText, Frame, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { isFrame } from "@/lib/comic/panels/contents";
import { panelFrame } from "@/lib/comic/layer-stack";
import { LayerIcons } from "../studio-controls";

const item = "min-w-0 shrink gap-1.5 rounded-lg px-1.5 text-xs hover:bg-background";

export function PanelBreadcrumbs({
  editor,
  showPage,
  showProperties,
}: {
  editor: ComicEditor;
  showPage: () => void;
  showProperties: () => void;
}) {
  const { layer, layerIndex, frame, page } = editor;
  if (!frame) return null;
  const child = layer?.id !== frame.id ? layer : undefined;
  const index = layerIndex.layers
    .filter((item) => {
      if (!isFrame(item)) return false;
      const ancestor = layerIndex.byId
        .get(item.id)
        ?.ancestors.filter((entry) => entry.panel)
        .at(-1);
      return !ancestor || panelFrame(ancestor)?.id === item.id;
    })
    .findIndex((item) => item.id === frame.id);
  const title = frame.name === "Case" ? "Case " + (index + 1) : frame.name;
  const Icon = child && (child.locked ? LockKeyhole : LayerIcons[child.kind]);
  return (
    <nav
      className="@container flex min-w-0 flex-1 items-center text-muted-foreground"
      aria-label="Sélection dans la planche"
    >
      <Button
        variant="ghost"
        title={page.name}
        aria-label={page.name}
        className={item + " shrink-0"}
        onClick={showPage}
      >
        <FileText className="size-3.5" />
        <span className="hidden max-w-24 truncate @[235px]:inline">{page.name}</span>
      </Button>
      <ChevronRight className="size-3 shrink-0" />
      <Button
        variant="ghost"
        className={item + " text-foreground"}
        title={"Case · " + title}
        aria-current={child ? undefined : "location"}
        aria-label={"Case · " + title}
        onClick={() => (child ? editor.selectLayer(frame.id) : showProperties())}
      >
        <Frame className="size-3.5 text-brand" />
        <span className="max-w-32 truncate">{title}</span>
      </Button>
      {child && Icon && (
        <>
          <ChevronRight className="size-3 shrink-0" />
          <Button
            variant="ghost"
            title={child.name}
            aria-current="location"
            className={item + " text-foreground"}
            onClick={showProperties}
          >
            <Icon className="size-3.5 text-[var(--studio-child)]" />
            <span className="truncate">{child.name}</span>
          </Button>
        </>
      )}
    </nav>
  );
}
