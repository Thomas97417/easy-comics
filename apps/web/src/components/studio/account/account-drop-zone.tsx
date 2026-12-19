import { useState, type ReactNode, type Ref } from "react";
import { ImagePlus } from "lucide-react";
import type { ComicEditor } from "@/hooks/use-comic-editor";

export function AccountDropZone({ ref, children, readOnly, importImages }: {
  ref?: Ref<HTMLDivElement>;
  children: ReactNode;
  readOnly: boolean;
  importImages: ComicEditor["importImages"];
}) {
  const [dropping, setDropping] = useState(false);
  return (
    <div
      ref={ref}
      className="relative -mr-px shrink-0 border-t p-2"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = readOnly ? "none" : "copy";
        setDropping(!readOnly);
      }}
      onDragLeave={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) setDropping(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDropping(false);
        if (!readOnly && event.dataTransfer.files.length) void importImages(Array.from(event.dataTransfer.files));
      }}
    >
      {children}
      {dropping && !readOnly && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center gap-2 rounded-lg border border-dashed border-primary bg-accent text-xs font-semibold text-accent-foreground">
          <ImagePlus className="size-4" aria-hidden="true" /> Déposer les images
        </div>
      )}
    </div>
  );
}
