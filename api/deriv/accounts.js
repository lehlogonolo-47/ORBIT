'use strict';

const {
  fetchWithTimeout,
  forwardDerivResponse,
  getSession,
  publicErrorMessage,
  sendJson
} = require('../../lib/oauth-session');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const session = getSession(req);
    if (!session) {
      return sendJson(res, 401, { error: 'Your Deriv session has expired. Sign in again.' });
    }

    const response = await fetchWithTimeout('https://api.derivws.com/trading/v1/options/accounts', {
      headers: { Authorization: `Bearer ${session.token}` }
    }, 15000);

    return await forwardDerivResponse(res, response, req);
  } catch (error) {
    if (error && error.code === 'CONFIG_ERROR') {
      return sendJson(res, 503, { error: publicErrorMessage(error) });
    }
    if (error && (error.code === 'UPSTREAM_TIMEOUT' || error.status === 504)) {
      return sendJson(res, 504, { error: publicErrorMessage(error) });
    }
    return sendJson(res, 502, { error: publicErrorMessage(error, 'Could not load Deriv accounts.') });
  }
};
