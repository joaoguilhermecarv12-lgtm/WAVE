import test from "node:test";
import assert from "node:assert/strict";
import tracks from "../api/tracks.js";

async function call(method = "GET") {
  const res = { statusCode: 0, setHeader() {}, end(body) { this.body = JSON.parse(body); } };
  await tracks({ method }, res);
  return res;
}
test("tracks lists configured library metadata", async t => {
  const oldUrl = process.env.SUPABASE_URL, oldKey = process.env.SUPABASE_ANON_KEY;
  process.env.SUPABASE_URL = "https://example.supabase.co"; process.env.SUPABASE_ANON_KEY = "test-placeholder";
  t.after(() => { if (oldUrl === undefined) delete process.env.SUPABASE_URL; else process.env.SUPABASE_URL = oldUrl;
    if (oldKey === undefined) delete process.env.SUPABASE_ANON_KEY; else process.env.SUPABASE_ANON_KEY = oldKey; });
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(new URL(url).pathname, "/rest/v1/wave_tracks");
    return Response.json([{ id: "1", title: "Teste", artist: "Autor", album: "", duration: 10,
      audio_url: "https://example.supabase.co/storage/v1/object/public/wave-audio/test.wav", cover_url: "", created_at: "2026-01-01" }]);
  });
  const res = await call(); assert.equal(res.statusCode, 200); assert.equal(res.body[0].title, "Teste");
  assert.equal((await call("POST")).statusCode, 405);
});
