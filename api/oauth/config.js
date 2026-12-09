'use strict';

const { getConfig, sendJson } = require('../../lib/oauth-session');

module.exports = (req, res) => {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return sendJson(res, 405, { error: 'Method not allowed.' });
  }
  try {
    const { clientId, redirectUri } = getConfig();
    return sendJson(res, 200, { clientId, redirectUri });
  } catch (error) {
    return sendJson(res, 503, { error: error.message });
  }
};
