'use strict';

const crypto = require('node:crypto');
const {
  getConfig,
  publicErrorMessage,
  sendJson,
  setPkceCookie
} = require('../../lib/oauth-session');

function setNoCacheRedirect(res, location) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Location', location);
  if (typeof res.status === 'function') {
    res.status(302);
  } else {
    res.statusCode = 302;
  }
  return res.end();
}

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  let config;
  try {
    config = getConfig();
  } catch (error) {
    const message = publicErrorMessage(error, 'Deriv OAuth sign-in is not configured on this server.');
    const accept = String((req.headers && req.headers.accept) || '').toLowerCase();
    if (accept.includes('application/json') && !accept.includes('text/html')) {
      return sendJson(res, 503, { error: message });
    }
    return setNoCacheRedirect(res, '/?oauth_error=not_configured');
  }

  const requestHost = req.headers && typeof req.headers.host === 'string' ? req.headers.host : '';
  if (!config.isLocalhost && requestHost && requestHost.toLowerCase() !== config.redirectHost.toLowerCase()) {
    return setNoCacheRedirect(res, `${config.redirectOrigin}/api/oauth/start`);
  }

  const state = crypto.randomBytes(32).toString('base64url');
  const codeVerifier = crypto.randomBytes(64).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

  setPkceCookie(res, req, { state, codeVerifier });

  const authorizationUrl = new URL('https://auth.deriv.com/oauth2/auth');
  authorizationUrl.searchParams.set('response_type', 'code');
  authorizationUrl.searchParams.set('client_id', config.clientId);
  authorizationUrl.searchParams.set('redirect_uri', config.redirectUri);
  authorizationUrl.searchParams.set('scope', 'trade');
  authorizationUrl.searchParams.set('state', state);
  authorizationUrl.searchParams.set('code_challenge', codeChallenge);
  authorizationUrl.searchParams.set('code_challenge_method', 'S256');

  return setNoCacheRedirect(res, authorizationUrl.toString());
};
