import { internalAction } from "../_generated/server";
import { link } from "./storage";
import { sha256, sign } from "../../storage/signature";

// Test d’intégration isolé. Ne lit ni ne modifie les fichiers de l’application.
export const connection = internalAction({
  args: {},
  handler: async () => {
    const key = "checks/" + crypto.randomUUID();
    const blob = new Blob([crypto.randomUUID()], { type: "application/octet-stream" });
    const info = { sha256: await sha256(blob), size: blob.size, contentType: blob.type };
    const put = await link(key, "PUT", info);
    const send = () => fetch(put, { method: "PUT", body: blob, headers: { "Content-Type": blob.type } });
    const upload = await send();
    if (!upload.ok) throw new Error("Échec du PUT R2 : " + upload.status);
    try {
      const url = await link(key, "GET");
      const read = await fetch(url);
      const head = await fetch(await link(key, "HEAD"), { method: "HEAD" });
      const prefix = await sign(process.env.FILES_URL!, process.env.FILES_SECRET!, key, "GET", { prefix: 3 });
      const range = await fetch(prefix);
      return {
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
