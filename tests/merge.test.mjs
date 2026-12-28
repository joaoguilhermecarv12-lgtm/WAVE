import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, merge, empty;
before(async () => {
  server = await createServer({
    configFile: false, logLevel: "silent", server: { middlewareMode: true, hmr: false, watch: null },
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  });
  ({ mergeAccount: merge, emptyAccount: empty } = await server.ssrLoadModule("/src/services/waveCloud.ts"));
});
after(() => server.close());

const favorites = ids => ({ ...empty(), favorites: ids });
const playlist = (name, cover = "") => ({ id: "p1", name, description: "", cover, trackIds: [] });
const withPlaylist = (...playlists) => ({ ...empty(), playlists });

test("combina inclusões e remoções locais com o servidor", () => {
  const result = merge(favorites(["a", "b"]), favorites(["a", "c"]), favorites(["a", "b", "d"]));
  assert.deepEqual(result.favorites.sort(), ["a", "c", "d"]);
});
test("aparelho novo não apaga dados do servidor", () => {
  assert.deepEqual(merge(empty(), empty(), favorites(["z"])).favorites, ["z"]);
});
test("playlist apagada em um lado continua apagada", () => {
  const synced = withPlaylist(playlist("n"));
  assert.equal(merge(synced, synced, empty()).playlists.length, 0);
  assert.equal(merge(synced, empty(), synced).playlists.length, 0);
});
test("edição local vence quando mudou desde a última sincronização", () => {
  const synced = withPlaylist(playlist("antigo"));
  assert.equal(merge(synced, withPlaylist(playlist("novo")), synced).playlists[0].name, "novo");
});
