import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { resolve } from "node:path";

// Convex cherche les paquets natifs externes dans le node_modules du backend.
// Bun peut installer Sharp à la racine du monorepo.
const hoisted = resolve(import.meta.dir, "../../../node_modules/sharp");
const local = resolve(import.meta.dir, "../node_modules");
if (existsSync(hoisted) && !existsSync(resolve(local, "sharp"))) {
  mkdirSync(local, { recursive: true });
  symlinkSync(hoisted, resolve(local, "sharp"), "junction");
}
