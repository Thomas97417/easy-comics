import type { ImagesBinding, R2Bucket, R2ObjectBody } from "@cloudflare/workers-types";
import { maxPublicationPageSize } from "../comic-file";
import { imageType, limitedBlob } from "./image";
import { sha256, type Metadata } from "./signature";

const formats = {
  card: { width: 720, height: 1440, quality: 86 },
  search: { width: 160, height: 224, quality: 80 },
};

type Size = keyof typeof formats;

export async function catalogThumbnails(bucket: R2Bucket, images: ImagesBinding, file: R2ObjectBody, params: URLSearchParams) {
  const targets = (["card", "search"] as const).flatMap(size => {
    const key = params.get(size);
    return key === null ? [] : [{ size, key }];
  });
  if (!targets.length || targets.some(({ key }) => !/^thumbnails\/catalog\/[\w-]+\/[a-f0-9-]{36}$/.test(key))) {
    return new Response(null, { status: 400 });
  }
  if (file.size > maxPublicationPageSize || !["image/jpeg", "image/webp"].includes(file.httpMetadata?.contentType ?? "")) {
    return new Response(null, { status: 415 });
  }

  try {
    // Une seule lecture R2, même lorsque les deux formats sont demandés.
    const [metadata, pixels] = file.body.tee();
    const info = await images.info(metadata);
    if (!("width" in info) || info.width * info.height > 32_000_000) return new Response(null, { status: 415 });
    const streams = targets.length === 2 ? pixels.tee() : [pixels];
    const result: Partial<Record<Size, Metadata>> = {};
    for (const [index, { key, size }] of targets.entries()) {
      const { width, height, quality } = formats[size];
      const output = await images.input(streams[index])
        .transform({ width, height, fit: "scale-down" })
        .output({ format: "image/webp", quality, anim: false });
      const blob = await limitedBlob(new Response(output.image() as ReadableStream), maxPublicationPageSize);
      if (!blob?.size) return new Response(null, { status: 502 });
      const bytes = await blob.arrayBuffer();
      const contentType = imageType(new Uint8Array(bytes));
      if (contentType !== "image/webp") return new Response(null, { status: 502 });
      const hash = await sha256(bytes);
      const saved = await bucket.put(key, bytes, {
        onlyIf: { etagDoesNotMatch: "*" }, httpMetadata: { contentType }, sha256: hash,
      });
      if (!saved) return new Response(null, { status: 409 });
      result[size] = { size: blob.size, contentType, sha256: hash };
    }
    return Response.json(result, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
