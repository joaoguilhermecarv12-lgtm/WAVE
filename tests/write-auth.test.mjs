import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import tracks from "../api/tracks.js";
import upload from "../api/upload.js";

const origin = "https://projeto.supabase.test";
process.env.SUPABASE_URL = origin;
process.env.SUPABASE_ANON_KEY = "anon-teste";

async function call(handler, body, authorization) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method: "POST", url: "/api", headers: { ...(authorization && { authorization }), "content-length": String(Buffer.byteLength(body)) },
  });
  const res = { statusCode: 200, headersSent: false, setHeader() {}, end(data) { this.body = data; } };
  await handler(req, res);
  return res.statusCode;
}
function mockFetch(t, authStatus) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input, init = {}) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith("/auth/v1/user")) return Response.json({ id: "u1" }, { status: authStatus });
    return Response.json([{ id: "1" }]);
  });
  return calls;
}
const track = JSON.stringify({ title: "T", artist: "A", source_type: "upload", audio_url: `${origin}/storage/v1/object/public/wave-audio/a.mp3` });
const cases = [["tracks", tracks, track, 201], ["upload", upload, "ID3 conteudo", 200]];

for (const [name, handler, body, ok] of cases) {
  test(`${name}: sem token ou com formato inválido responde 401 sem chamar o Supabase`, async t => {
    const calls = mockFetch(t, 200);
    assert.equal(await call(handler, body), 401);
    assert.equal(await call(handler, body, "Basic abc"), 401);
    assert.equal(calls.length, 0);
  });
  test(`${name}: token recusado responde 401 e nada é gravado`, async t => {
    const calls = mockFetch(t, 401);
    assert.equal(await call(handler, body, "Bearer a.b.c"), 401);
    assert.equal(calls.length, 1);
  });
  test(`${name}: falha no Auth responde 502 e nada é gravado`, async t => {
    const calls = mockFetch(t, 500);
    assert.equal(await call(handler, body, "Bearer a.b.c"), 502);
    assert.equal(calls.length, 1);
  });
  test(`${name}: token válido grava em nome do usuário`, async t => {
    const calls = mockFetch(t, 200);
    assert.equal(await call(handler, body, "Bearer a.b.c"), ok);
    assert.equal(calls[1].init.headers.Authorization, "Bearer a.b.c");
  });
}
