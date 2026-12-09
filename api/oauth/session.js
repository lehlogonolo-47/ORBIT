'use strict';

const { getSession, publicErrorMessage, sendJson } = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const session = getSession(req);
    return sendJson(res, 200, { authenticated: Boolean(session) });
  } catch (error) {
    if (error && error.code === 'CONFIG_ERROR') {
      return sendJson(res, 503, {
        authenticated: false,
        error: publicErrorMessage(error, 'Deriv OAuth sign-in is not configured on this server.')
      });
    }
    return sendJson(res, 503, {
      authenticated: false,
      error: publicErrorMessage(error, 'Deriv OAuth sign-in is not configured on this server.')
    });
  }
};
