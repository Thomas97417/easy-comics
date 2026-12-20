import type { ImagesBinding, R2ObjectBody } from "@cloudflare/workers-types";

// Rognage et redimensionnement à la lecture. Aucun dérivé public ou permanent.
export async function previewImage(images: ImagesBinding, file: R2ObjectBody, params: URLSearchParams, headers: HeadersInit) {
  const size = Number(params.get("preview"));
  if (![480, 768, 900, 1200].includes(size)) return new Response(null, { status: 400 });
  try {
    let source = file.body;
    let trim;
    if (params.has("crop")) {
      const area = params.get("crop")!.split(",").map(Number);
      const [x, y, width, height] = area;
      if (area.length !== 4 || !area.every(Number.isFinite) || x < 0 || y < 0 || width < 1 || height < 1 ||
          x + width > 100 || y + height > 100) return new Response(null, { status: 400 });
      const [metadata, pixels] = source.tee();
      const info = await images.info(metadata);
      if (!("width" in info) || info.width * info.height > 4_000_000) return new Response(null, { status: 415 });
      source = pixels;
      trim = {
        left: Math.floor(info.width * x / 100), top: Math.floor(info.height * y / 100),
        width: Math.max(1, Math.floor(info.width * width / 100)),
        height: Math.max(1, Math.floor(info.height * height / 100)),
      };
    }
    const input = images.input(source);
    const result = await (trim ? input.transform({ trim }) : input)
      .transform({ width: size, height: size, fit: trim ? "contain" : "scale-down" })
      .output({ format: "image/jpeg", quality: 90 });
    return new Response(result.image() as ReadableStream, { headers: { ...headers, "Content-Type": "image/jpeg" } });
  } catch {
    return new Response(null, { status: 502 });
  }
}
