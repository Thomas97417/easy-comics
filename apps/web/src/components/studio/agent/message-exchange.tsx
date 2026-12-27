import type { ReactNode } from "react";
import { LoaderCircle, Sparkles } from "lucide-react";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { AttachmentList } from "./attachments";
import { MessageAnnotations } from "./message-annotations";
import { MessageAttachments } from "./message-images";
import type { ComposerAttachment, Turn } from "./types";
import type { DraftGallery } from "./use-draft-images";

export type PendingMessage = Pick<Turn, "requestId" | "text" | "annotations"> & {
  attachments: ComposerAttachment[];
  gallery: DraftGallery;
};

export function MessageExchange({ draftKey, message, children }: {
  draftKey: string;
  message: Turn | PendingMessage;
  children?: ReactNode;
}) {
  const saved = "_id" in message;
  return (
    <li className="space-y-5 px-4 py-5 text-sm leading-[1.65] @min-[600px]/chat:px-6 @min-[600px]/chat:text-[15px] [overflow-wrap:anywhere]">
      <article
        aria-label="Votre message"
        className="ml-auto w-fit max-w-[88%] space-y-1.5 rounded-2xl bg-muted px-4 py-2.5"
      >
        <h3 className="sr-only">Vous</h3>
        {message.text && <p className="whitespace-pre-wrap">{message.text}</p>}
        {!!message.annotations?.length && <MessageAnnotations notes={message.annotations} />}
        {saved ? <MessageAttachments draftKey={draftKey} turn={message} />
          : <AttachmentList attachments={message.attachments} gallery={message.gallery} />}
      </article>
      <article aria-label="Réponse de l’agent" className="space-y-2.5">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold">
          <Sparkles aria-hidden="true" className="size-3.5 text-primary" />
          Agent IA
        </h3>
        {saved ? children : (
          <Trace>
            <TraceLine status="running" className="font-medium">
              <TraceIcon><LoaderCircle className="text-primary motion-safe:animate-spin" /></TraceIcon>
              <TraceTitle role="status">Préparation de la demande…</TraceTitle>
            </TraceLine>
          </Trace>
        )}
      </article>
    </li>
  );
}
