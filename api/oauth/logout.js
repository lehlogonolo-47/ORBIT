'use strict';

const { assertSameOrigin, clearSessionCookie, sendJson } = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  try {
    assertSameOrigin(req);
    clearSessionCookie(res);
    return sendJson(res, 200, { authenticated: false });
  } catch (error) {
    return sendJson(res, 403, { error: error.message });
  }
};
