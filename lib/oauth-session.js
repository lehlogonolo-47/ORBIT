'use strict';

const crypto = require('node:crypto');

const COOKIE_NAME = 'orbit_deriv_session';

function sendJson(res, status, payload) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8').send(JSON.stringify(payload));
}

function getConfig() {
  const clientId = process.env.DERIV_CLIENT_ID;
  const redirectUri = process.env.DERIV_REDIRECT_URI;
  if (!clientId || !redirectUri) throw new Error('OAuth is not configured. Set DERIV_CLIENT_ID and DERIV_REDIRECT_URI.');
  let parsedRedirect;
  try { parsedRedirect = new URL(redirectUri); } catch { throw new Error('DERIV_REDIRECT_URI must be an absolute URL.'); }
  if ((parsedRedirect.protocol !== 'https:' && parsedRedirect.hostname !== 'localhost') || parsedRedirect.hash) {
    throw new Error('DERIV_REDIRECT_URI must use HTTPS and must not include a fragment.');
  }
  getKey();
  return { clientId, redirectUri };
}

function getKey() {
  const secret = process.env.SESSION_SECRET || '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('SESSION_SECRET must be a 32-byte value encoded as 64 hexadecimal characters.');
  return Buffer.from(secret, 'hex');
}

function getRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  return {};
}

function assertSameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) throw new Error('Missing request origin.');
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); } catch { throw new Error('Invalid request origin.'); }
  const requestHost = req.headers['x-forwarded-host'] || req.headers.host;
  if (parsedOrigin.host !== requestHost || !['http:', 'https:'].includes(parsedOrigin.protocol)) {
    throw new Error('Cross-origin request rejected.');
  }
}

function encryptSession(payload) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decryptSession(value) {
  if (!value || value.length > 4096) return null;
  try {
    const data = Buffer.from(value, 'base64url');
    if (data.length < 29) return null;
    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const ciphertext = data.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
    decipher.setAuthTag(tag);
    const payload = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8'));
    if (!payload.token || !Number.isFinite(payload.expiresAt) || payload.expiresAt <= Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

function getSession(req) {
  const cookies = String(req.headers.cookie || '').split(';');
  const prefix = `${COOKIE_NAME}=`;
  const cookie = cookies.map((part) => part.trim()).find((part) => part.startsWith(prefix));
  if (!cookie) return null;
  try {
    return decryptSession(decodeURIComponent(cookie.slice(prefix.length)));
  } catch {
    return null;
  }
}

function setSessionCookie(res, token, expiresIn) {
  const maxAge = Math.max(0, Math.floor(expiresIn) - 60);
  const value = encryptSession({ token, expiresAt: Date.now() + maxAge * 1000 });
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(value)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`);
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

async function forwardDerivResponse(res, response) {
  const body = await response.text();
  res.status(response.status);
  res.setHeader('Content-Type', response.headers.get('content-type') || 'application/json; charset=utf-8');
  res.send(body);
}

module.exports = {
  assertSameOrigin,
  clearSessionCookie,
  forwardDerivResponse,
  getConfig,
  getRequestBody,
  getSession,
  sendJson,
  setSessionCookie
};
