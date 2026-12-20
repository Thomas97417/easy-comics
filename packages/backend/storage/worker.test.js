import { expect, test } from "bun:test";
import { sha256, sign } from "./signature";
import { fakeBucket, origin, secret } from "../testing/bucket";

const key = "files/test";

test("les URL signées s’appliquent à un seul fichier, contenu, verbe et délai", async () => {
  const send = fakeBucket();
  const blob = new Blob(["abc"], { type: "image/png" });
  const upload = { size: blob.size, contentType: blob.type, sha256: await sha256(blob) };
  const put = await sign(origin, secret, key, "PUT", { upload });
  const init = { method: "PUT", body: blob, headers: { "Content-Length": "3" } };
  expect((await send(put.replace("/test?", "/different?"), init)).status).toBe(403);
  expect((await send(put.replace("size=3", "size=2"), init)).status).toBe(403);
  expect((await send(put, init)).status).toBe(201);
  expect((await send(put, init)).status).toBe(412);
  const read = await sign(origin, secret, key, "GET");
  const file = await send(read);
  expect(file.headers.get("cache-control")).toContain("no-store");
  expect(await file.text()).toBe("abc");
  expect((await send(read, { method: "DELETE" })).status).toBe(403);
  expect((await send(read.split("?")[0])).status).toBe(403);
  expect((await send(read.replace(/exp=\d+/, "exp=1"))).status).toBe(403);
  expect((await send(await sign(origin, secret, key, "GET", { published: true }))).headers.get("cache-control")).toContain("immutable");
  expect((await send(await sign(origin, secret, key, "DELETE"), { method: "DELETE" })).status).toBe(204);
  expect((await send(read)).status).toBe(404);
});
