import { setupObjects } from "./objects";
import { convexTest } from "convex-test";
import schema from "../convex/schema";

// Les modules de test officiels utilisent import.meta.glob, fourni par Vite mais absent de bun test.
async function component(name, entry) {
  const dir = new URL("./dist/component/", import.meta.resolve(`@convex-dev/${name}/package.json`));
  const { default: schema } = await import(new URL("schema.js", dir).href);
  return [schema, {
    "./_generated/api.js": () => import(new URL("_generated/api.js", dir).href),
    [`./${entry}.js`]: () => import(new URL(`${entry}.js`, dir).href),
  }];
}

const rateLimiter = await component("rate-limiter", "lib");
const polar = await component("polar", "lib");
const betterAuth = await component("better-auth", "adapter");

export function createConvexTest(modules) {
  setupObjects();
  const t = convexTest(schema, {
    "./files/storage.ts": () => import("../convex/files/storage"),
    "./files/organize.ts": () => import("../convex/files/organize"),
    "./_generated/api.js": () => import("../convex/_generated/api"),
    ...modules,
  });
  t.registerComponent("rateLimiter", ...rateLimiter);
  t.registerComponent("betterAuth", ...betterAuth);
  t.registerComponent("polar", ...polar);
  return t;
}
