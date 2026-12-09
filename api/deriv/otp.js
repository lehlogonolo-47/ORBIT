'use strict';

const {
  assertSameOrigin,
  fetchWithTimeout,
  forwardDerivResponse,
  getRequestBody,
  getSession,
  publicErrorMessage,
  sendJson
} = require('../../lib/oauth-session');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    assertSameOrigin(req);
    const session = getSession(req);
    if (!session) {
      return sendJson(res, 401, { error: 'Your Deriv session has expired. Sign in again.' });
    }

    const { accountId } = getRequestBody(req);
    if (typeof accountId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(accountId)) {
      return sendJson(res, 400, { error: 'Choose a valid Deriv account.' });
    }

    const response = await fetchWithTimeout(
      `https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.token}` }
      },
      15000
    );

    return await forwardDerivResponse(res, response, req);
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
    return sendJson(res, 502, { error: publicErrorMessage(error, 'Could not connect to Deriv.') });
  }
};
