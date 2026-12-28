const CALLBACK = 'wave://auth/callback';

function parse(value) {
  try { return new URL(value); } catch { return null; }
}

// Navegação permitida: somente a origem do próprio Wave.
const isAppUrl = (value, appUrl) => parse(value)?.origin === new URL(appUrl).origin;

// Único endereço que o site pode pedir para abrir como login.
function isAuthorizeUrl(value) {
  const url = parse(value);
  return Boolean(url && url.protocol === 'https:' && url.hostname.endsWith('.supabase.co') && !url.username &&
    url.pathname === '/auth/v1/authorize' && url.searchParams.get('provider') === 'google' &&
    url.searchParams.get('redirect_to') === CALLBACK);
}

const isCallbackUrl = value => {
  const url = parse(value);
  return Boolean(url && url.protocol === 'wave:' && url.host === 'auth' && url.pathname === '/callback');
};

module.exports = { isAppUrl, isAuthorizeUrl, isCallbackUrl };
