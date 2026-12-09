'use strict';

const { getConfig, getConfigDiagnostics, publicErrorMessage, sendJson } = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }

  try {
    const { clientId, redirectUri } = getConfig();
    return sendJson(res, 200, {
      enabled: true,
      clientId,
      redirectUri,
      startUrl: '/api/oauth/start'
    });
  } catch (error) {
    return sendJson(res, 503, {
      enabled: false,
      error: publicErrorMessage(error, 'Deriv OAuth sign-in is not configured on this server.'),
      diagnostics: getConfigDiagnostics()
    });
  }
};
