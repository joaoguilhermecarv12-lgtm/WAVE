import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import deezer from "../api/deezer.js";
import lyrics from "../api/lyrics.js";

test("HTTP handlers return catalog and lyrics JSON", async t => {
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", async input => {
    const url = new URL(input);
    if (url.hostname === "api.deezer.com") return Response.json({ tracks: { data: [] }, albums: { data: [] }, artists: { data: [] } });
    if (url.hostname === "lrclib.net") return Response.json({ trackName: "Fixture", artistName: "Test", plainLyrics: "Texto de teste", syncedLyrics: null });
    return realFetch(input);
  });
  const server = createServer((req, res) => {
    const handler = req.url.startsWith("/api/lyrics") ? lyrics : deezer;
    void handler(req, res);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = "http://127.0.0.1:" + server.address().port;
    for (const path of ["/api/deezer?type=chart", "/api/lyrics?title=Fixture&artist=Test"]) {
      const response = await realFetch(base + path);
      assert.equal(response.status, 200);
      assert.match(response.headers.get("content-type"), /json/);
      await response.json();
    }
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
