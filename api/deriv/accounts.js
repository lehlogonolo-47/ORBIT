'use strict';

const { forwardDerivResponse, getSession, sendJson } = require('../../lib/oauth-session');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  try {
    const session = getSession(req);
    if (!session) return sendJson(res, 401, { error: 'Your Deriv session has expired. Sign in again.' });
    const response = await fetch('https://api.derivws.com/trading/v1/options/accounts', {
      headers: { Authorization: `Bearer ${session.token}` }
    });
    return await forwardDerivResponse(res, response);
  } catch (error) {
    return sendJson(res, 502, { error: error.message || 'Could not load Deriv accounts.' });
  }
};
