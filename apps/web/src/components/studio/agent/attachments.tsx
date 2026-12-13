import { useRef } from "react";
import { Check, FileText, ImagePlus, Paperclip, X } from "lucide-react";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import {
  DropdownMenu,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ComicPage } from "@/lib/comic/model";
import { IconButton, StudioMenu } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import { SavedImage, Thumbnail } from "./thumbnail";
import type { ComposerAttachment, Turn } from "./types";

export function AttachmentMenu({
  pages,
  attachments,
  busy,
  addImages,
  addPage,
}: {
  pages: ComicPage[];
  attachments: ComposerAttachment[];
  busy?: boolean;
  addImages: (files: File[]) => void;
  addPage: (page: ComicPage) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const full = attachments.length >= maxAgentAttachments;
  const disabled = busy || full;
  const attachedPages = new Set(attachments.flatMap((item) => item.kind === "page" ? [item.page.id] : []));

  return (
    <>
      <input
        type="file"
        multiple
        ref={input}
        hidden
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = "";
          addImages(files);
        }}
      />
      <DropdownMenu modal={false}>
        <ActionTooltip
          description={full ? "Quatre pièces jointes au maximum" : "Joindre une image ou une page du projet"}
          disabled={disabled}
        >
          <DropdownMenuTrigger
            disabled={disabled}
            render={<IconButton label="Ajouter une pièce jointe" title={undefined} />}
          >
            <Paperclip aria-hidden="true" />
          </DropdownMenuTrigger>
        </ActionTooltip>
        <StudioMenu side="top" className="w-60 max-w-[calc(100vw-1rem)]">
          <DropdownMenuItem onClick={() => input.current?.click()}>
            <ImagePlus aria-hidden="true" /> Choisir des images…
          </DropdownMenuItem>
          <DropdownMenuSeparator className="mx-1 my-1" />
          <DropdownMenuGroup>
            <DropdownMenuLabel className="px-2 pt-1.5 pb-1 text-[11px]">Ajouter une page de référence</DropdownMenuLabel>
            {pages.map((page) => (
              <DropdownMenuItem
                key={page.id}
                disabled={attachedPages.has(page.id)}
                onClick={() => addPage(page)}
              >
                <FileText aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate" title={page.name}>{page.name}</span>
                {attachedPages.has(page.id) && <Check aria-hidden="true" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
        </StudioMenu>
      </DropdownMenu>
    </>
  );
}

export function AttachmentList({
  attachments,
  busy,
  remove,
}: {
  attachments: ComposerAttachment[];
  busy?: boolean;
  remove: (index: number) => void;
}) {
  if (!attachments.length) return null;
  return (
    <ul aria-label="Pièces jointes" className="flex flex-wrap items-center gap-2 border-b px-2.5 py-2">
      {attachments.map((item, index) => item.kind === "page" ? (
        <li
          key={`page:${item.page.id}`}
          className="flex max-w-full items-center gap-1.5 rounded-md border bg-muted/50 py-0.5 pl-2 pr-0.5"
        >
          <FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 truncate text-xs" title={item.page.name}>{item.page.name}</span>
          <IconButton label={`Retirer la page « ${item.page.name} »`} className="size-6" disabled={busy} onClick={() => remove(index)}>
            <X aria-hidden="true" className="size-3.5" />
          </IconButton>
        </li>
      ) : (
        <li key={`image:${index}`} className="relative">
          <Thumbnail source={item.file} alt={item.file.name} />
          <IconButton
            label={`Retirer ${item.file.name}`}
            className="absolute -end-1 -top-1 size-6 border bg-background"
            disabled={busy}
            onClick={() => remove(index)}
          >
            <X aria-hidden="true" className="size-3.5" />
          </IconButton>
        </li>
      ))}
    </ul>
  );
}

export function MessageAttachments({ draftKey, turn }: { draftKey: string; turn: Turn }) {
  if (!turn.attachments.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {turn.attachments.map((file, index) => {
        const page = turn.referencePages?.find((reference) => reference.file === file);
        return page ? (
          <div key={file} className="flex max-w-full items-center gap-2 rounded-md border bg-background/70 p-1 pr-2">
            <SavedImage draftKey={draftKey} file={file} alt="" className="h-9 w-7 object-contain" />
            <span className="truncate text-xs" title={page.name}>{page.name}</span>
          </div>
        ) : (
          <SavedImage key={file} draftKey={draftKey} file={file} alt={`Pièce jointe ${index + 1}`} />
        );
      })}
    </div>
  );
}
