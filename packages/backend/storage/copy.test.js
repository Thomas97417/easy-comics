import { expect, test } from "bun:test";
import { fakeBucket, origin, secret } from "../testing/bucket";
import { sha256, sign } from "./signature";

async function put(send, path, text) {
  const body = new Blob([text], { type: "application/octet-stream" });
  const upload = { size: body.size, contentType: body.type, sha256: await sha256(body) };
  const url = await sign(origin, secret, path, "PUT", { upload });
  expect((await send(url, { method: "PUT", body })).status).toBe(201);
  return upload;
}

test("copie R2 signée et vérifiée, relançable sans écraser un autre objet", async () => {
  const send = fakeBucket();
  const from = "staging/" + crypto.randomUUID();
  const dest = "projects/alice/abc/" + crypto.randomUUID();
  const upload = await put(send, from, "planche");
  const read = await sign(origin, secret, dest, "GET", { from });
  expect(await (await send(read)).text()).toBe("planche");
  const copy = await sign(origin, secret, dest, "POST", { from, upload });
  const post = async url => (await send(url, { method: "POST" })).status;
  expect(await post(copy.replace("abc", "def"))).toBe(403);
  expect(await post(copy.replace("staging", "files"))).toBe(403);
  expect(await post(await sign(origin, secret, dest, "POST", { from, upload: { ...upload, size: 9 } }))).toBe(409);
  expect(await post(copy)).toBe(204);
  await send(await sign(origin, secret, from, "DELETE"), { method: "DELETE" });
  expect(await post(copy)).toBe(204);
  const different = await put(send, from, "seconde");
  expect(await post(await sign(origin, secret, dest, "POST", { from, upload: different }))).toBe(409);
  expect(await (await send(read)).text()).toBe("planche");
});

test("l’ancien lien d’un objet déplacé reste soumis à sa signature", async () => {
  const send = fakeBucket();
  const old = "files/" + crypto.randomUUID();
  const target = "publications/abc/" + crypto.randomUUID();
  await put(send, target, "page");
  await put(send, "redirects/legacy", JSON.stringify({ [old]: target }));
  const read = await sign(origin, secret, old, "GET", { published: true });
  expect((await send(read.split("?")[0])).status).toBe(403);
  expect(await (await send(read)).text()).toBe("page");
  expect((await send(await sign(origin, secret, "files/" + crypto.randomUUID(), "GET"))).status).toBe(404);
});
