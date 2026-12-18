import { useContext } from "react";
import { createPortal } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { StudioAnnotationContext } from "./annotations/mode";

export function AgentLoading({ selected = true }: { selected?: boolean }) {
  const mode = useContext(StudioAnnotationContext);
  const status = (
    <div role="status" className="flex items-center gap-2 px-4 py-5 text-[13px] text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-4 shrink-0 text-primary motion-safe:animate-spin" />
      Ouverture de l’agent…
    </div>
  );
  if (!selected || !mode?.active) return status;
  return createPortal(
    <div className="storyboard-tools fixed inset-x-0 z-40 mx-auto w-fit rounded-xl border bg-popover shadow-xl">
      {status}
    </div>,
    document.body,
  );
}
