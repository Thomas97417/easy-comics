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
