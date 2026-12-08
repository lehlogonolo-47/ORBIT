'use strict';

const {
  assertSameOrigin,
  forwardDerivResponse,
  getRequestBody,
  getSession,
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
    if (!session) return sendJson(res, 401, { error: 'Your Deriv session has expired. Sign in again.' });
    const { accountId } = getRequestBody(req);
    if (typeof accountId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(accountId)) {
      return sendJson(res, 400, { error: 'Choose a valid Deriv account.' });
    }
    const response = await fetch(`https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` }
    });
    return await forwardDerivResponse(res, response);
  } catch (error) {
    return sendJson(res, 502, { error: error.message || 'Could not connect to Deriv.' });
  }
};
