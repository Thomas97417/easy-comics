// Depuis packages/backend, exécuter « bun collection/render-webtoons.ts »
// et ouvrir le lien local. Le répertoire affiché sert ensuite à import.ts.
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { webtoonSamples } from "./webtoons";

const bundle = await Bun.build({
  entrypoints: [join(import.meta.dir, "render-episodes.ts")],
  target: "browser",
  loader: { ".woff": "file", ".woff2": "file" },
});
if (!bundle.success) throw new AggregateError(bundle.logs);
const assets = new Map<string, Blob>(bundle.outputs.map((output) => ["/" + output.path.split("/").pop(), output]));
for (const { art } of webtoonSamples) {
  assets.set(art, Bun.file(join(import.meta.dir, "../../../apps/web/public", art)));
}

const path = "/" + crypto.randomUUID();
const server = Bun.serve({
  hostname: "127.0.0.1", port: 0,
  async fetch(request): Promise<Response> {
    const { pathname, host } = new URL(request.url);
    if (host !== server.url.host) return new Response(null, { status: 403 });
    if (request.method === "GET") {
      const file = assets.get(pathname);
      if (file) return new Response(file);
      if (pathname === path) return new Response(
        '<!doctype html><meta charset="utf-8"><title>Trame · Rendu local</title>' +
        '<link rel="stylesheet" href="/render-episodes.css"><body><script type="module" src="/render-episodes.js"></script>',
        { headers: { "Content-Type": "text/html", "Referrer-Policy": "no-referrer" } },
      );
    }
    if (pathname !== path || request.method !== "POST" || request.headers.get("origin") !== server.url.origin) {
      return new Response(null, { status: 404 });
    }
    const files = await request.formData();
    const dir = await mkdtemp(join(tmpdir(), "trame-webtoons-"));
    for (const [name, file] of files) {
      if (!/^[a-z0-9-]+\.jpg$/.test(name) || typeof file === "string") throw new Error("Fichier inattendu.");
      await Bun.write(join(dir, name), file);
    }
    console.log("Rendus disponibles dans", dir);
    void server.stop();
    return new Response("OK");
  },
});
console.log("Ouvrir", new URL(path, server.url).href);
