import type { ReactNode } from "react";
import { FileText, X } from "lucide-react";
import { IconButton } from "../studio-controls";
import type { AgentProps } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  id: string;
  referenceId: string;
  selectedImageCount: number;
  rolePicker: ReactNode;
  removeReference: () => void;
};

export function ComposerContext({ editor, id, referenceId, selectedImageCount, rolePicker, removeReference }: Props) {
  const { comic, page, selectedEntries } = editor;
  const selection = selectedEntries.map(({ name }) => name.trim() || "Sans nom").join(", ");

  return (
    <div className="mb-2 grid shrink-0 gap-2 text-xs leading-4">
      <div className="flex items-start gap-2">
        <div id={id} className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 text-muted-foreground">
            <FileText aria-hidden="true" className="size-3.5 shrink-0" />
            {comic.webtoon ? "Séquence active" : "Planche active"}
          </p>
          <p className="mt-0.5 truncate font-semibold" title={page.name}>{page.name}</p>
          <p className="text-muted-foreground">Tous les calques modifiables</p>
        </div>
        {rolePicker}
      </div>
      {selectedEntries.length > 0 && (
        <div className="grid gap-1 border-t pt-2">
          <p id={referenceId + "-label"} className="text-muted-foreground">Repère pour l’agent</p>
          <div className="flex w-fit max-w-full min-w-0 items-center gap-1 rounded-md bg-accent pr-0.5 pl-2.5 font-medium text-accent-foreground">
            <span id={referenceId} title={selection} className="min-w-0 truncate">
              {selectedEntries.length > 1 ? selectedEntries.length + " calques" : selection}
            </span>
            <IconButton
              label="Retirer le repère"
              aria-describedby={referenceId}
              className="size-7 text-accent-foreground hover:bg-primary/10 hover:text-accent-foreground"
              onClick={removeReference}
            >
              <X aria-hidden="true" className="size-3.5" />
            </IconButton>
          </div>
          {selectedImageCount > 0 && (
            <p className="text-muted-foreground">
              {selectedImageCount === 1 ? "Image jointe au message" : selectedImageCount + " images jointes au message"}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
