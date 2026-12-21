import { useQuery } from "@tanstack/react-query";
import { useContext } from "react";
import { ImageIcon } from "lucide-react";
import { useObjectUrl } from "@/hooks/use-object-url";
import type { FileId } from "@/lib/comic/agent/files";
import { agentImageQuery } from "@/lib/comic/agent/image-cache";
import { cn } from "@/lib/utils";
import { AgentImageSession } from "./image-session";

export function Thumbnail({
  source,
  alt,
  className,
}: {
  source?: string | Blob;
  alt: string;
  className?: string;
}) {
  const url = useObjectUrl(source);
  return url ? (
    <img src={url} alt={alt} className={cn("size-11 shrink-0 rounded-md border object-cover", className)} />
  ) : (
    <span
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={!alt}
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground",
        className,
      )}
    >
      <ImageIcon aria-hidden="true" className="size-4" />
    </span>
  );
}

export function useSavedImage(draftKey: string, file: FileId, enabled = true) {
  const session = useContext(AgentImageSession);
  const { data, isError } = useQuery(agentImageQuery(enabled ? session : null, draftKey, file));
  return { url: useObjectUrl(data), unavailable: isError };
}

export function SavedImage({
  draftKey,
  file,
  alt,
  className,
  enabled,
}: {
  draftKey: string;
  file: FileId;
  alt: string;
  className?: string;
  enabled?: boolean;
}) {
  const { url } = useSavedImage(draftKey, file, enabled);
  return <Thumbnail source={url} alt={alt} className={className} />;
}
