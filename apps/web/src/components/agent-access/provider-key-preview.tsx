import type { ProviderKeyPreview } from "@my-better-t-app/backend/agent/key-preview";

export function providerKeyPreviewParts({ prefix, suffix, maskedLength }: ProviderKeyPreview) {
  const mask = maskedLength === undefined ? "…" : "•".repeat(maskedLength);
  return [prefix, mask, suffix] as const;
}

export function ProviderKeyPreviewText({ preview }: { preview: ProviderKeyPreview }) {
  const [prefix, mask, suffix] = providerKeyPreviewParts(preview);
  return (
    <span className="inline-flex max-w-full items-center overflow-hidden align-middle font-mono whitespace-nowrap">
      {prefix && <span className="shrink-0">{prefix}</span>}
      <span aria-hidden="true" className="min-w-0 overflow-hidden">{mask}</span>
      <span className="shrink-0">{suffix}</span>
    </span>
  );
}
