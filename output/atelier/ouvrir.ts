// Lancement depuis la racine du dépôt avec bun output/atelier/ouvrir.ts
import { createServer } from "vite";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const folder = import.meta.dir;
process.chdir(resolve(folder, "../../apps/web"));
const server = await createServer({
  server: { host: "localhost", port: 6120, strictPort: true },
  plugins: [{
    name: "ouvrir-la-baleine",
    configureServer(vite) {
      vite.middlewares.use(async (req, res, next) => {
        const path = req.url?.split("?")[0];
        const archive = path === "/baleine/album.trame";
        if (!archive && path !== "/baleine") return next();
        try {
          const content = await readFile(resolve(folder, archive ? "album.trame" : "ouvrir.html"));
          res.setHeader("Content-Type", archive ? "application/octet-stream" : "text/html; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(content);
        } catch (error) {
          next(error);
        }
      });
    },
  }],
});
await server.listen();
console.log("Ouvrir le manga dans Trame → http://localhost:6120/baleine");
