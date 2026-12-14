import type { ProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";

export function ProviderKeyPreviewText({ preview }: { preview: ProviderKeyPreview }) {
  const mask = preview.maskedLength === undefined ? "…" : "•".repeat(preview.maskedLength);

  return (
    <span className="inline-flex max-w-full items-center overflow-hidden align-middle font-mono whitespace-nowrap">
      {preview.prefix && <span className="shrink-0">{preview.prefix}</span>}
      <span aria-hidden="true" className="min-w-0 overflow-hidden">{mask}</span>
      <span className="shrink-0">{preview.suffix}</span>
    </span>
  );
}
