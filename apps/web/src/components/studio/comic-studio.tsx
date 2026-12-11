import { useRef, useState } from "react";
import { useComicEditor } from "@/hooks/use-comic-editor";
import { LayersPanel } from "./layers-panel";
import { PropertiesPanel } from "./properties-panel";
import { StudioDialogs } from "./studio-dialogs";
import { StudioHeader } from "./studio-header";
import type { StudioDialog } from "./studio-header";
import { useStudioShortcuts } from "./use-studio-shortcuts";
import { Workspace } from "./workspace";
import type { StudioPanel } from "./workspace";
import type { CanvasTool } from "./comic-canvas";

export function ComicStudio() {
  const editor = useComicEditor();
  const [dialog, setDialog] = useState<StudioDialog | null>(null);
  const [tool, setTool] = useState<CanvasTool>("select");
  const [panel, setPanel] = useState<StudioPanel | null>(null);
  const [keepAspect, setKeepAspect] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const importLayer = useRef<string | undefined>(undefined);

  function chooseImages(layerId?: string) {
    const input = fileInput.current;
    if (!input) return;
    importLayer.current = layerId;
    input.multiple = !layerId;
    input.click();
  }

  const closePanel = () => setPanel(null);
  useStudioShortcuts(editor, setTool, closePanel, dialog !== null);

  return (
    <div className="grid h-svh grid-rows-[52px_minmax(0,1fr)] overflow-hidden bg-background sm:grid-rows-[60px_minmax(0,1fr)]">
      <StudioHeader editor={editor} openDialog={setDialog} />
      <div className="relative grid min-h-0 min-w-0 grid-cols-1 lg:grid-cols-[230px_minmax(0,1fr)_262px] xl:grid-cols-[248px_minmax(0,1fr)_280px]">
        <LayersPanel
          editor={editor}
          open={panel === "layers"}
          onClose={closePanel}
          onSelectLayer={(id) => {
            editor.selectLayer(id);
            setTool("select");
            closePanel();
          }}
          onImport={() => chooseImages()}
        />
        <Workspace
          editor={editor}
          keepAspect={keepAspect}
          tool={tool}
          setTool={setTool}
          panel={panel}
          togglePanel={(next) => setPanel(panel === next ? null : next)}
          onImport={chooseImages}
        />
        <PropertiesPanel
          editor={editor}
          keepAspect={keepAspect}
          onToggleAspect={() => setKeepAspect(!keepAspect)}
          open={panel === "properties"}
          onClose={closePanel}
          onImport={chooseImages}
        />
        {panel && (
          <button
            type="button"
            aria-label="Fermer le panneau"
            className="absolute inset-0 z-20 bg-foreground/15 lg:hidden"
            onClick={closePanel}
          />
        )}
      </div>
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (!files.length) return;
          void editor.importImages(files, { layerId: importLayer.current });
          setTool("select");
          closePanel();
        }}
      />
      {dialog && (
        <StudioDialogs
          key={dialog}
          editor={editor}
          dialog={dialog}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
