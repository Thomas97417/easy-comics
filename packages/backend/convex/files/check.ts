import { internalAction } from "../_generated/server";
import { comicFileType, inspectComicFile } from "../../comic-file";
import { link } from "./storage";
import { validateUpload } from "./uploads";
import { sha256, sign } from "../../storage/signature";

// Test d’intégration isolé. Ne lit ni ne modifie les fichiers de l’application.
export const connection = internalAction({
  args: {},
  handler: async () => {
    const key = "checks/" + crypto.randomUUID();
    const asset = new Blob([crypto.randomUUID()]);
    const manifest = new Blob([JSON.stringify({
      version: 1, comic: { title: "Test R2", pages: [{}] }, assets: [{ type: "image/png", size: asset.size }],
    })]);
    const header = new ArrayBuffer(4);
    new DataView(header).setUint32(0, manifest.size);
    const blob = new Blob([header, manifest, asset], { type: comicFileType });
    const info = { sha256: await sha256(blob), size: blob.size, contentType: blob.type };
    const put = await link(key, "PUT", info);
    const send = () => fetch(put, { method: "PUT", body: blob, headers: { "Content-Type": blob.type } });
    const upload = await send();
    if (!upload.ok) throw new Error("Échec du PUT R2 : " + upload.status);
    try {
      const sample = { key, ...info };
      const draft = await validateUpload(sample, "draft", manifest.size);
      const fallback = await validateUpload(sample, "draft");
      const { offset } = await inspectComicFile(draft, blob.size);
      const url = await link(key, "GET");
      const read = await fetch(url);
      const head = await fetch(await link(key, "HEAD"), { method: "HEAD" });
      const prefix = await sign(process.env.FILES_URL!, process.env.FILES_SECRET!, key, "GET", { prefix: 3 });
      const range = await fetch(prefix);
      return {
        manifest: draft.size === offset && offset === blob.size - asset.size,
        fallback: await sha256(fallback) === await sha256(draft),
        partial: range.headers.get("X-File-Size") === String(blob.size) &&
          await range.text() === await blob.slice(0, 3).text(),
        readable: read.ok && await sha256(await read.blob()) === info.sha256,
        verified: head.ok && head.headers.get("X-File-Sha256") === info.sha256,
        private: (await fetch(url.split("?")[0])).status === 403,
        immutable: (await send()).status === 412,
      };
    } finally {
      const deleted = await fetch(await link(key, "DELETE"), { method: "DELETE" });
      if (!deleted.ok) throw new Error("Échec de suppression du fichier de test.");
    }
  },
});
