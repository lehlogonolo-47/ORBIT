'use strict';

const {
  assertSameOrigin,
  clearPkceCookie,
  fetchWithTimeout,
  getConfig,
  getPkceCookie,
  getRequestBody,
  publicErrorMessage,
  safeEqual,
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
    const { clientId, clientSecret, redirectUri } = getConfig();
    const { code, state } = getRequestBody(req);

    if (typeof code !== 'string' || code.length === 0 || code.length > 4096) {
      return sendJson(res, 400, { error: 'Invalid OAuth callback data. Please sign in again.' });
    }

    const pkce = getPkceCookie(req);
    clearPkceCookie(res, req);

    if (!pkce) {
      return sendJson(res, 400, {
        error: 'Your sign-in session did not carry over to this browser tab. Please tap Continue with Deriv again in your main browser (Safari/Chrome) or use a Personal Access Token.',
        code: 'pkce_missing'
      });
    }

    if (typeof state !== 'string' || state.length === 0 || state.length > 512 || !safeEqual(pkce.state, state)) {
      return sendJson(res, 400, {
        error: 'Your Deriv sign-in verification expired or did not match. Please try signing in again.',
        code: 'pkce_mismatch'
      });
    }

    const codeVerifier = pkce.codeVerifier;

    const bodyParams = {
      grant_type: 'authorization_code',
      client_id: clientId,
      code,
      code_verifier: codeVerifier,
      redirect_uri: redirectUri
    };
    if (clientSecret) {
      bodyParams.client_secret = clientSecret;
    }
    const body = new URLSearchParams(bodyParams);

    const response = await fetchWithTimeout('https://auth.deriv.com/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    }, 15000);

    const rawText = await response.text();
    let result = null;
    try {
      result = rawText ? JSON.parse(rawText) : null;
    } catch {
      result = null;
    }

    if (!result || typeof result !== 'object') {
      return sendJson(res, response.ok || response.status >= 500 ? 502 : 401, {
        error: 'Deriv returned an unexpected response while completing sign-in. Please try again.'
      });
    }

    const expiresIn = Number(result.expires_in);
    if (!response.ok || typeof result.access_token !== 'string' || !result.access_token || !Number.isFinite(expiresIn) || expiresIn <= 0) {
      const upstreamMessage = typeof result.error_description === 'string' && result.error_description
        ? result.error_description
        : (typeof result.error === 'string' && result.error ? result.error : 'Deriv could not complete sign-in. Please try again.');
      return sendJson(res, 401, { error: upstreamMessage });
    }

    setSessionCookie(res, req, result.access_token, expiresIn);
    return sendJson(res, 200, { authenticated: true });
  } catch (error) {
    if (error && error.code === 'CONFIG_ERROR') {
      return sendJson(res, 503, { error: publicErrorMessage(error) });
    }
    if (error && error.status === 400) {
      return sendJson(res, 400, { error: publicErrorMessage(error, 'Invalid JSON request body.') });
    }
    if (error && error.status === 403) {
      return sendJson(res, 403, { error: publicErrorMessage(error) });
    }
    if (error && (error.code === 'UPSTREAM_TIMEOUT' || error.status === 504)) {
      return sendJson(res, 504, { error: publicErrorMessage(error) });
    }
    return sendJson(res, 502, { error: publicErrorMessage(error, 'Could not complete Deriv sign-in.') });
  }
};
