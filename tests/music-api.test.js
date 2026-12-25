import test from "node:test";
import assert from "node:assert/strict";
import deezer from "../api/deezer.js";
import lyrics from "../api/lyrics.js";

function response() {
  return { statusCode: 0, headers: {}, body: "",
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
    end(body) { this.body = body; },
    get data() { return JSON.parse(this.body); },
  };
}
async function call(handler, url, method = "GET") {
  const res = response();
  await handler({ url, method }, res);
  return res;
}
function upstream(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}
test("Deezer validates inputs and normalizes chart metadata", async t => {
  assert.equal((await call(deezer, "/api/deezer?type=invalid")).statusCode, 400);
  assert.equal((await call(deezer, "/api/deezer?type=track&id=no")).statusCode, 400);
  assert.equal((await call(deezer, "/api/deezer", "POST")).statusCode, 405);
  t.mock.method(globalThis, "fetch", async () => upstream({
    tracks: { data: [{ id: 1, title: "Faixa", preview: "https://example.invalid/audio", artist: { id: 2, name: "Artista" }, album: { id: 3, title: "Álbum" } }] },
    albums: { data: [] }, artists: { data: [] },
  }));
  const res = await call(deezer, "/api/deezer?type=chart");
  assert.equal(res.statusCode, 200);
  assert.equal(res.data.tracks[0].title, "Faixa");
  assert.equal("preview" in res.data.tracks[0], false);
  assert.match(res.headers["cache-control"], /s-maxage=3600/);
});
test("Deezer search forwards category and query", async t => {
  let requested;
  t.mock.method(globalThis, "fetch", async url => { requested = new URL(url); return upstream({ data: [{ id: 4, name: "Artista" }] }); });
  const res = await call(deezer, "/api/deezer?type=search&category=artist&q=teste");
  assert.equal(requested.pathname, "/search/artist");
  assert.equal(requested.searchParams.get("q"), "teste");
  assert.equal(res.data.artists[0].id, 4);
});
test("LRCLIB falls back to matching search results", async t => {
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    requests.push({ url: new URL(url), options });
    return requests.length === 1 ? upstream({}, 404) : upstream([
      { trackName: "Faixa", artistName: "Outro", plainLyrics: "Outro texto" },
      { trackName: "Faixa", artistName: "Artista", duration: 120, plainLyrics: "Linha de teste", syncedLyrics: null },
    ]);
  });
  const res = await call(lyrics, "/api/lyrics?title=Faixa&artist=Artista&duration=120");
  assert.equal(requests[0].url.searchParams.get("track_name"), "Faixa");
  assert.equal(requests[0].options.headers["User-Agent"], "WaveApp/1.0");
  assert.equal(requests[1].url.pathname, "/api/search");
  assert.equal(res.data.plainLyrics, "Linha de teste");
});
test("LRCLIB missing and upstream errors have distinct responses", async t => {
  assert.equal((await call(lyrics, "/api/lyrics")).statusCode, 400);
  const mock = t.mock.method(globalThis, "fetch", async () => upstream({}, 404));
  const missing = await call(lyrics, "/api/lyrics?title=Faixa&artist=Artista");
  assert.equal(missing.statusCode, 200); assert.equal(missing.data, null);
  mock.mock.mockImplementation(async () => { throw new Error("offline"); });
  assert.equal((await call(lyrics, "/api/lyrics?title=Faixa&artist=Artista")).statusCode, 502);
});
