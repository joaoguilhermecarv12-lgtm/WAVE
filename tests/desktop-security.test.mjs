import test from "node:test";
import assert from "node:assert/strict";
import security from "../desktop/security.js";

const { isAppUrl, isAuthorizeUrl, isCallbackUrl } = security;
const app = "https://wave-nu-bay.vercel.app/login";
const authorize = "https://abc.supabase.co/auth/v1/authorize?provider=google&redirect_to=wave%3A%2F%2Fauth%2Fcallback";

test("navega só dentro da origem do app", () => {
  assert.ok(isAppUrl("https://wave-nu-bay.vercel.app/app", app));
  for (const url of ["https://wave-nu-bay.vercel.app.evil.test/", "http://wave-nu-bay.vercel.app/", "file:///etc/passwd", ""])
    assert.equal(isAppUrl(url, app), false, url);
});
test("abre externamente só o login Google do Supabase", () => {
  assert.ok(isAuthorizeUrl(authorize));
  for (const url of [authorize.replace("supabase.co", "evil.test"), authorize.replace("https:", "http:"),
    authorize.replace("google", "github"), authorize.replace("wave%3A", "https%3A"), "file:///C:/x.exe"])
    assert.equal(isAuthorizeUrl(url), false, url);
});
test("aceita só o retorno wave://auth/callback", () => {
  assert.ok(isCallbackUrl("wave://auth/callback?code=1"));
  for (const url of ["wave://auth/outro", "wave://evil/callback", "https://auth/callback", "--local"])
    assert.equal(isCallbackUrl(url), false, url);
});
