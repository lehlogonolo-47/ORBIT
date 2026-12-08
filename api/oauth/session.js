'use strict';

const { getSession, sendJson } = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  try {
    const session = getSession(req);
    return sendJson(res, 200, { authenticated: Boolean(session) });
  } catch (error) {
    return sendJson(res, 503, { error: error.message });
  }
};
