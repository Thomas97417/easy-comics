// Même limite que les 16 millions de caractères Base64 des fournisseurs directs.
export const maxImageBytes = 12_000_000;
export const imageTypes = ["image/png", "image/jpeg", "image/webp"] as const;

export function imageType(bytes: Uint8Array) {
  const starts = (...magic: number[]) => magic.every((byte, i) => bytes[i] === byte);
  if (starts(137, 80, 78, 71, 13, 10, 26, 10)) return "image/png";
  if (starts(255, 216, 255)) return "image/jpeg";
  if (starts(82, 73, 70, 70) && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") return "image/webp";
  return null;
}

// Même sans Content-Length ou en cas de réponse compressée, borner la lecture réelle.
export async function limitedBlob(response: Response, maxBytes: number) {
  if (!response.body || Number(response.headers.get("content-length")) > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return new Blob(chunks, { type: response.headers.get("content-type")?.split(";")[0] });
}
