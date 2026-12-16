import type { ReactNode } from "react";
import { FileText, ScanLine, X } from "lucide-react";
import { IconButton } from "../studio-controls";
import type { AgentProps } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  id: string;
  referenceId: string;
  selectedImageCount: number;
  rolePicker: ReactNode;
  removeReference: () => void;
  children: ReactNode;
};

export function ComposerContext({
  editor, id, referenceId, selectedImageCount, rolePicker, removeReference, children,
}: Props) {
  const { comic, page, selectedEntries } = editor;
  const selection = selectedEntries.map(({ name }) => name.trim() || "Sans nom").join(", ");

  return (
    <div className="mb-2 grid shrink-0 grid-cols-1 gap-2 text-xs leading-4">
      <div className="flex items-start gap-2">
        <div id={id} className="min-w-0 flex-1">
          <p className="flex h-6 items-center gap-1.5 text-muted-foreground">
            <FileText aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="shrink-0">{comic.webtoon ? "Séquence active" : "Planche active"}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-semibold text-foreground" title={page.name}>{page.name}</span>
          </p>
          <p className="pl-5 text-[11px] text-muted-foreground">Tous les calques modifiables</p>
        </div>
        {rolePicker}
      </div>
      <div className="divide-y overflow-hidden rounded-lg border bg-muted/40 empty:hidden">
        {selectedEntries.length > 0 && (
          <div className="flex items-center">
            <div id={referenceId} className="min-w-0 flex-1 border-r px-2.5 py-1.5">
              <div className="flex items-center gap-1.5 font-medium">
                <ScanLine aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="shrink-0">Repère pour l’agent</span>
                <span id={referenceId + "-name"} title={selection}
                  className="ml-auto truncate rounded bg-accent px-1.5 py-0.5 text-[11px] text-accent-foreground">
                  {selectedEntries.length > 1 ? selectedEntries.length + " calques" : selection}
                </span>
              </div>
              {selectedImageCount > 0 && (
                <p className="pl-5.5 text-[11px] text-muted-foreground">
                  {selectedImageCount === 1 ? "Image jointe au message" : selectedImageCount + " images jointes au message"}
                </p>
              )}
            </div>
            <IconButton label="Retirer le repère" aria-describedby={referenceId + "-name"}
              className="mx-3 size-8 shrink-0" onClick={removeReference}>
              <X aria-hidden="true" className="size-3.5" />
            </IconButton>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}
