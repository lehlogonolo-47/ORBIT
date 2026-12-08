'use strict';

const {
  assertSameOrigin,
  getConfig,
  getRequestBody,
  sendJson,
  setSessionCookie
} = require('../../lib/oauth-session');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  try {
    assertSameOrigin(req);
    const { clientId, redirectUri } = getConfig();
    const { code, codeVerifier } = getRequestBody(req);
    if (typeof code !== 'string' || code.length > 4096 ||
        typeof codeVerifier !== 'string' || !/^[A-Za-z0-9._~-]{43,128}$/.test(codeVerifier)) {
      return sendJson(res, 400, { error: 'Invalid OAuth callback data. Please sign in again.' });
    }

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri
    });
    const response = await fetch('https://auth.deriv.com/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    });
    const result = await response.json();
    if (!response.ok || !result.access_token || !Number.isFinite(Number(result.expires_in))) {
      return sendJson(res, 401, { error: result.error_description || result.error || 'Deriv could not complete sign-in. Please try again.' });
    }

    setSessionCookie(res, result.access_token, Number(result.expires_in));
    return sendJson(res, 200, { authenticated: true });
  } catch (error) {
    return sendJson(res, 400, { error: error.message || 'Could not complete Deriv sign-in.' });
  }
};
