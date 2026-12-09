'use strict';

const {
  assertSameOrigin,
  clearPkceCookie,
  clearSessionCookie,
  publicErrorMessage,
  sendJson
} = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    assertSameOrigin(req);
    clearSessionCookie(res, req);
    clearPkceCookie(res, req);
    return sendJson(res, 200, { authenticated: false });
  } catch (error) {
    if (error && error.code === 'CONFIG_ERROR') {
      return sendJson(res, 503, { error: publicErrorMessage(error) });
    }
    return sendJson(res, 403, { error: publicErrorMessage(error, 'Cross-origin request rejected.') });
  }
};
