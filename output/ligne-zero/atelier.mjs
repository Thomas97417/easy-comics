// Exécuter avec « bun output/ligne-zero/atelier.mjs » à la racine du dépôt.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../../apps/web/", import.meta.url));
process.chdir(root);
const server = await createServer({
  root,
  server: { host: "localhost", port: 3077, strictPort: true },
  plugins: [{
    name: "ligne-zero",
    configureServer(vite) {
      vite.middlewares.use("/ligne-zero", async (req, res, next) => {
        const path = req.url.split("?")[0].slice(1) || "lire.html";
        if (!/^(lire\.html|atelier\/0[123]\.comic|pages\/0[123]\/0[1-6]\.jpg|atelier\/ouvrir\.js)$/.test(path)) {
          return next();
        }
        try {
          const data = await readFile(new URL(path, import.meta.url));
          const mime = { html: "text/html", js: "text/javascript", jpg: "image/jpeg", comic: "application/octet-stream" };
          res.setHeader("Content-Type", mime[path.split(".").pop()]);
          res.setHeader("Cache-Control", "no-store");
          res.end(data);
        } catch (error) {
          next(error);
        }
      });
    },
  }],
});
await server.listen();
console.log("Ligne Zéro est disponible sur http://localhost:3077/ligne-zero/");
