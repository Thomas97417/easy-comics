import { expect, test } from "bun:test";
import { basename, join } from "node:path";

test("les chemins des modules envoyés à Convex utilisent des caractères autorisés", () => {
  const files = new Bun.Glob("**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}");
  const paths = [...files.scanSync({ cwd: join(import.meta.dir, "../convex") })];
  // Convex ignores generated files and files with multiple dots, such as *.test.ts.
  const modules = paths.filter(
    (path) => !path.startsWith("_generated/") && basename(path).split(".").length === 2,
  );
  expect(modules.length).toBeGreaterThan(0);
  expect(modules.filter((path) => /[^a-zA-Z0-9_./]/.test(path))).toEqual([]);
});

test("les fonctions backend n’utilisent pas l’API de stockage de fichiers Convex", async () => {
  const cwd = join(import.meta.dir, "../convex");
  const files = new Bun.Glob("**/*.{js,ts}");
  for (const path of files.scanSync({ cwd })) {
    if (path.startsWith("_generated/")) continue;
    const source = await Bun.file(join(cwd, path)).text();
    expect(source, path).not.toMatch(/\bctx\.storage\b|\bdb\.system\.query\(["']_storage["']/);
  }
});
