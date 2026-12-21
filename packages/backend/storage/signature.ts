const encoder = new TextEncoder();

export function hex(bytes: ArrayBuffer) {
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256(input: string | Blob | ArrayBuffer) {
  const bytes = typeof input === "string" ? encoder.encode(input) : input instanceof Blob ? await input.arrayBuffer() : input;
  return hex(await crypto.subtle.digest("SHA-256", bytes));
}

function signingKey(secret: string) {
  if (secret.length < 32) throw new Error("Clé de stockage absente ou trop courte.");
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function payload(url: URL, method: string) {
  const params = new URLSearchParams(url.search);
  params.delete("sig");
  return encoder.encode([method, url.pathname, params.toString()].join("\n"));
}

export type Metadata = { size: number; contentType: string; sha256: string };
export type Operation = "GET" | "PUT" | "DELETE" | "HEAD" | "POST";
export type Crop = { x: number; y: number; width: number; height: number };
export type Preview = { size: number; crop?: Crop };
export type LinkOptions = {
  upload?: Metadata; published?: boolean; prefix?: number; from?: string;
  preview?: Preview; importHash?: string; drawingHash?: string;
  catalog?: Partial<Record<"card" | "search", string>>;
};

export async function sign(origin: string, secret: string, key: string, method: Operation,
  options: LinkOptions = {}) {
  const url = new URL("/" + key, origin);
  if (options.from) url.searchParams.set("from", options.from);
  if (options.importHash) url.searchParams.set("import", options.importHash);
  if (options.drawingHash) url.searchParams.set("draw", options.drawingHash);
  if (options.catalog?.card) url.searchParams.set("card", options.catalog.card);
  if (options.catalog?.search) url.searchParams.set("search", options.catalog.search);
  if (options.preview) {
    const { size, crop } = options.preview;
    url.searchParams.set("preview", String(size));
    if (crop) url.searchParams.set("crop", [crop.x, crop.y, crop.width, crop.height].join(","));
  }
  const now = Math.floor(Date.now() / 1000);
  // Même URL dans les listes et le lecteur, même après un nouveau rendu SSR.
  const expires = options.published ? (Math.floor(now / 86400) + 7) * 86400 : now + (method === "PUT" ? 900 : 300);
  url.searchParams.set("exp", String(expires));
  if (options.prefix) url.searchParams.set("prefix", String(options.prefix));
  if (options.published) url.searchParams.set("cache", "1");
  if (options.upload) {
    const { size, contentType, sha256 } = options.upload;
    url.searchParams.set("size", String(size));
    url.searchParams.set("type", contentType);
    url.searchParams.set("sha256", sha256);
  }
  url.searchParams.set("sig", hex(await crypto.subtle.sign("HMAC", await signingKey(secret), payload(url, method))));
  return url.href;
}

export async function verify(url: URL, method: string, secret: string) {
  const signature = url.searchParams.get("sig") ?? "";
  const expires = Number(url.searchParams.get("exp"));
  if (!/^[0-9a-f]{64}$/.test(signature) || !Number.isSafeInteger(expires) || expires * 1000 <= Date.now()) return false;
  const bytes = Uint8Array.from(signature.match(/../g)!, b => parseInt(b, 16));
  return crypto.subtle.verify("HMAC", await signingKey(secret), bytes, payload(url, method));
}
