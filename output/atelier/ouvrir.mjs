#!/usr/bin/env node
// Depuis la racine du dépôt, lancer « bun run output/atelier/ouvrir.mjs ».
import { createReadStream } from "node:fs";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const assets = new Map([
  ["/le-phare", ["album.html", "text/html; charset=utf-8"]],
  ["/le-phare/lire.pdf", ["../pdf/Le-Phare-en-fuite.pdf", "application/pdf"]],
  ...["01", "02", "03"].map(n => ["/le-phare/" + n, [n + ".trame", "application/octet-stream"]]),
]);

// Seul ce serveur de développement ajoute les fichiers de l’album à Trame.
process.chdir(fileURLToPath(new URL("../../apps/web/", import.meta.url)));
const server = await createServer({
  server: { host: "localhost", port: 3192, strictPort: true },
  plugins: [{
    name: "album-local",
    configureServer(vite) {
      vite.middlewares.use((req, res, next) => {
        const asset = assets.get(req.url);
        if (!asset || req.method !== "GET") return next();
        res.setHeader("Content-Type", asset[1]);
        res.setHeader("Cache-Control", "no-store");
        createReadStream(new URL(asset[0], import.meta.url)).on("error", next).pipe(res);
      });
    },
  }],
});
await server.listen();
console.log("Le Phare en fuite · http://localhost:3192/le-phare");
