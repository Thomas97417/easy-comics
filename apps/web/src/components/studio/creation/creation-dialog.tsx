import { createContext } from "react";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PanelDesigner } from "./panel-designer";
import { GraphicsDesigner } from "./graphics-designer";

export type CreationTool = "shape" | "newShape" | "cut" | "sound" | "effect" | "editSound" | "editEffect";
export const CreationContext = createContext<(tool: CreationTool) => void>(() => {});

export type DesignerProps = {
  editor: ComicEditor;
  close: (applied?: boolean) => void;
};

export function CreationDialog({ tool, editor, close }: DesignerProps & { tool: CreationTool }) {
  const panel = tool === "shape" || tool === "cut" || tool === "newShape";
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-h-[94dvh] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-2xl p-0 shadow-xl sm:max-w-[34rem]">
        {panel ? (
          <PanelDesigner tool={tool} editor={editor} close={close} />
        ) : (
          <GraphicsDesigner tool={tool} editor={editor} close={close} />
        )}
      </DialogContent>
    </Dialog>
  );
}
