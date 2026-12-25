import test from "node:test";
import assert from "node:assert/strict";
import handler from "../api/lyrics.js";

async function call(url) {
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; }, end(body) { this.body = JSON.parse(body); } };
  await handler({ method: "GET", url }, res);
  return res;
}
test("lyrics cache coalesces requests and preserves synced metadata", async t => {
  let count = 0;
  t.mock.method(globalThis, "fetch", async () => {
    count++;
    return Response.json({ trackName: "Fixture", artistName: "Test", duration: 20, syncedLyrics: "[00:00.00] Linha A", plainLyrics: null });
  });
  const url = "/api/lyrics?title=Fixture&artist=Test&duration=20";
  const [a, b] = await Promise.all([call(url), call(url)]);
  assert.equal(a.statusCode, 200); assert.deepEqual(a.body, b.body);
  assert.ok(a.body.syncedLyrics); await call(url); assert.equal(count, 1);
});
test("lyrics rejects mismatched records and invalid metadata", async t => {
  assert.equal((await call("/api/lyrics?title=Fixture")).statusCode, 400);
  t.mock.method(globalThis, "fetch", async () => Response.json({ trackName: "Other", artistName: "Test", plainLyrics: "Teste" }));
  assert.equal((await call("/api/lyrics?title=Mismatch&artist=Test")).body, null);
});
test("cached-only lookup does not fall back to live lookup", async t => {
  let path;
  t.mock.method(globalThis, "fetch", async url => { path = new URL(url).pathname; return new Response(null, { status: 404 }); });
  const res = await call("/api/lyrics?title=Cached&artist=Test&cached=1");
  assert.equal(path, "/api/get-cached"); assert.equal(res.body, null);
});
