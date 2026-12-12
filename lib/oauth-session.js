'use strict';

const crypto = require('node:crypto');

const SESSION_COOKIE_NAME = 'orbit_deriv_session';
const PKCE_COOKIE_NAME = 'orbit_oauth_pkce';
const PKCE_TTL_MS = 10 * 60 * 1000;
const PKCE_MAX_AGE_SECONDS = 600;
const MAX_ENCRYPTED_COOKIE_LENGTH = 3800;
const MAX_DECRYPTED_COOKIE_LENGTH = 4096;
const MAX_REQUEST_BODY_BYTES = 16384;
const MAX_UPSTREAM_BODY_BYTES = 524288;

function createConfigError(message) {
  const error = new Error(message);
  error.code = 'CONFIG_ERROR';
  return error;
}

function createHttpError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

function isLocalhostHostname(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function normalizeHost(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return '';
  const trimmed = hostHeader.trim().toLowerCase();
  if (!trimmed) return '';
  try {
    const parsed = new URL(`http://${trimmed}`);
    const host = parsed.host.toLowerCase();
    if (parsed.port === '443') {
      return host.slice(0, -4);
    }
    return host;
  } catch {
    return trimmed.replace(/:(443|80)$/, '');
  }
}

function extractHostname(hostHeader) {
  if (!hostHeader || typeof hostHeader !== 'string') return '';
  try {
    return new URL(`http://${hostHeader}`).hostname.toLowerCase();
  } catch {
    return '';
  }
}

function sendJson(res, status, payload) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (typeof res.status === 'function') {
    res.status(status);
  } else {
    res.statusCode = status;
  }
  const body = JSON.stringify(payload);
  if (typeof res.send === 'function') {
    return res.send(body);
  }
  return res.end(body);
}

function cleanEnvValue(raw) {
  if (raw === undefined || raw === null) return '';
  let value = String(raw).trim();
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value;
}

function getKey() {
  const secret = cleanEnvValue(process.env.SESSION_SECRET);
  if (!secret) {
    throw createConfigError('SESSION_SECRET must be a 64-character hex key or a passphrase of at least 32 characters.');
  }
  if (/^(.)\1+$/s.test(secret)) {
    throw createConfigError('SESSION_SECRET must not be a repeated-character placeholder value.');
  }
  if (/^[a-f0-9]{64}$/i.test(secret)) {
    return Buffer.from(secret, 'hex');
  }
  if (secret.length >= 32) {
    return crypto.createHash('sha256').update(secret, 'utf8').digest();
  }
  throw createConfigError('SESSION_SECRET must be a 64-character hex key or a passphrase of at least 32 characters.');
}

function resolveConfigState() {
  const clientId = cleanEnvValue(process.env.DERIV_CLIENT_ID);
  const rawRedirect = cleanEnvValue(process.env.DERIV_REDIRECT_URI);
  const clientSecret = cleanEnvValue(process.env.DERIV_CLIENT_SECRET);
  const prodUrl = cleanEnvValue(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  const rawSessionSecret = cleanEnvValue(process.env.SESSION_SECRET);

  let redirectUri = rawRedirect;
  if (!redirectUri && prodUrl) {
    redirectUri = /^https?:\/\//i.test(prodUrl)
      ? prodUrl
      : `https://${prodUrl.replace(/\/+$/, '')}/`;
  }

  if (redirectUri && !/^https?:\/\//i.test(redirectUri) && !redirectUri.includes('://')) {
    const isLocalTarget = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(redirectUri);
    redirectUri = `${isLocalTarget ? 'http://' : 'https://'}${redirectUri}`;
  }

  let parsedRedirect = null;
  let isLocalhost = false;
  let redirectErrorReason = null;
  let redirectParseFailed = false;

  if (!redirectUri) {
    redirectErrorReason = 'missing_redirect_uri';
  } else {
    try {
      parsedRedirect = new URL(redirectUri);
      isLocalhost = isLocalhostHostname(parsedRedirect.hostname.toLowerCase());
      const protocolOk = parsedRedirect.protocol === 'https:' || (isLocalhost && parsedRedirect.protocol === 'http:');
      if (parsedRedirect.hash || redirectUri.includes('#')) {
        redirectErrorReason = 'redirect_has_fragment';
      } else if (!protocolOk) {
        redirectErrorReason = 'invalid_redirect_uri';
      }
    } catch {
      redirectParseFailed = true;
      redirectErrorReason = 'invalid_redirect_uri';
    }
  }

  let sessionSecretValid = false;
  try {
    getKey();
    sessionSecretValid = true;
  } catch {
    sessionSecretValid = false;
  }

  let reason = null;
  if (!clientId) {
    reason = 'missing_client_id';
  } else if (redirectErrorReason) {
    reason = redirectErrorReason;
  } else if (!sessionSecretValid) {
    reason = 'invalid_session_secret';
  }

  return {
    clientId,
    clientSecret,
    redirectUri,
    parsedRedirect,
    isLocalhost,
    redirectErrorReason,
    redirectParseFailed,
    hasClientId: Boolean(clientId),
    hasRedirectUri: Boolean(redirectUri),
    hasSessionSecret: Boolean(rawSessionSecret),
    sessionSecretValid,
    reason
  };
}

function getConfigDiagnostics() {
  const state = resolveConfigState();
  return {
    hasClientId: state.hasClientId,
    hasRedirectUri: state.hasRedirectUri,
    hasSessionSecret: state.hasSessionSecret,
    reason: state.reason
  };
}

function getConfig() {
  const state = resolveConfigState();
  if (!state.clientId || !state.redirectUri) {
    throw createConfigError('OAuth is not configured. Set DERIV_CLIENT_ID and DERIV_REDIRECT_URI.');
  }
  if (state.redirectParseFailed || !state.parsedRedirect) {
    throw createConfigError('DERIV_REDIRECT_URI must be an absolute URL.');
  }
  if (state.redirectErrorReason === 'redirect_has_fragment' || state.redirectErrorReason === 'invalid_redirect_uri') {
    throw createConfigError('DERIV_REDIRECT_URI must use HTTPS (except localhost/127.0.0.1) and must not include a fragment.');
  }

  getKey();

  return {
    clientId: state.clientId,
    clientSecret: state.clientSecret,
    redirectUri: state.redirectUri,
    redirectOrigin: state.parsedRedirect.origin,
    redirectHost: state.parsedRedirect.host,
    isLocalhost: state.isLocalhost
  };
}

function isSecureCookie(req, redirectUri) {
  const protoHeader = req && req.headers ? req.headers['x-forwarded-proto'] : undefined;
  const forwardedProto = typeof protoHeader === 'string'
    ? protoHeader.split(',')[0].trim().toLowerCase()
    : '';
  if (forwardedProto === 'https') return true;
  if (req && req.socket && req.socket.encrypted) return true;

  const effectiveRedirect = cleanEnvValue(redirectUri || process.env.DERIV_REDIRECT_URI);
  if (effectiveRedirect) {
    try {
      const parsed = new URL(effectiveRedirect);
      if (parsed.protocol === 'https:') return true;
      if (parsed.protocol === 'http:' && isLocalhostHostname(parsed.hostname.toLowerCase())) {
        const reqHost = extractHostname(req && req.headers && req.headers.host);
        if (!reqHost || isLocalhostHostname(reqHost)) {
          return false;
        }
      }
    } catch {
      // Ignore malformed redirectUri here and fall through to host check / fail-secure true
    }
  }

  const reqHost = extractHostname(req && req.headers && req.headers.host);
  if (isLocalhostHostname(reqHost) && (forwardedProto === 'http' || !forwardedProto)) {
    return false;
  }
  return true;
}

function appendSetCookie(res, cookieString) {
  const existing = typeof res.getHeader === 'function' ? res.getHeader('Set-Cookie') : undefined;
  if (!existing) {
    res.setHeader('Set-Cookie', cookieString);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieString]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieString]);
  }
}

function encryptPayload(payload) {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  const value = Buffer.concat([iv, tag, encrypted]).toString('base64url');
  if (value.length > MAX_ENCRYPTED_COOKIE_LENGTH) {
    throw new Error('Encrypted payload exceeds maximum cookie size.');
  }
  return value;
}

function decryptPayload(value) {
  const key = getKey();
  if (typeof value !== 'string' || !value || value.length > MAX_DECRYPTED_COOKIE_LENGTH) {
    return null;
  }
  try {
    const data = Buffer.from(value, 'base64url');
    if (data.length < 29) return null;
    const iv = data.subarray(0, 12);
    const tag = data.subarray(12, 28);
    const ciphertext = data.subarray(28);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    const parsed = JSON.parse(decrypted);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function readCookie(req, name) {
  const rawCookie = req && req.headers ? req.headers.cookie : '';
  if (!rawCookie || typeof rawCookie !== 'string') return null;
  const prefix = `${name}=`;
  const parts = rawCookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const rawValue = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(rawValue);
      } catch {
        return null;
      }
    }
  }
  return null;
}

function buildCookieString(name, value, maxAge, secure) {
  const expires =
    maxAge > 0
      ? new Date(Date.now() + maxAge * 1000).toUTCString()
      : 'Thu, 01 Jan 1970 00:00:00 GMT';
  const attributes = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
    `Expires=${expires}`
  ];
  if (secure) {
    attributes.push('Secure');
  }
  return attributes.join('; ');
}

function setPkceCookie(res, req, { state, codeVerifier }) {
  const value = encryptPayload({
    state,
    codeVerifier,
    expiresAt: Date.now() + PKCE_TTL_MS
  });
  const secure = isSecureCookie(req);
  appendSetCookie(res, buildCookieString(PKCE_COOKIE_NAME, value, PKCE_MAX_AGE_SECONDS, secure));
}

function getPkceCookie(req) {
  getKey();
  const raw = readCookie(req, PKCE_COOKIE_NAME);
  if (!raw) return null;
  const payload = decryptPayload(raw);
  if (
    !payload ||
    typeof payload.state !== 'string' ||
    !payload.state ||
    typeof payload.codeVerifier !== 'string' ||
    !payload.codeVerifier ||
    !Number.isFinite(payload.expiresAt) ||
    payload.expiresAt <= Date.now()
  ) {
    return null;
  }
  return payload;
}

function clearPkceCookie(res, req) {
  const secure = isSecureCookie(req);
  appendSetCookie(res, buildCookieString(PKCE_COOKIE_NAME, '', 0, secure));
}

function setSessionCookie(res, req, token, expiresIn) {
  const numericExpiresIn = Number(expiresIn);
  if (!Number.isFinite(numericExpiresIn) || numericExpiresIn <= 0) {
    throw new Error('Session expiration must be a positive number of seconds.');
  }
  let maxAge = Math.floor(numericExpiresIn) - 60;
  if (maxAge < 30) {
    maxAge = Math.max(1, Math.floor(numericExpiresIn));
  }
  const value = encryptPayload({
    token,
    expiresAt: Date.now() + maxAge * 1000
  });
  const secure = isSecureCookie(req);
  appendSetCookie(res, buildCookieString(SESSION_COOKIE_NAME, value, maxAge, secure));
}

function getSession(req) {
  getKey();
  const raw = readCookie(req, SESSION_COOKIE_NAME);
  if (!raw) return null;
  const payload = decryptPayload(raw);
  if (
    !payload ||
    typeof payload.token !== 'string' ||
    !payload.token ||
    !Number.isFinite(payload.expiresAt) ||
    payload.expiresAt <= Date.now()
  ) {
    return null;
  }
  return payload;
}

function clearSessionCookie(res, req) {
  const secure = isSecureCookie(req);
  appendSetCookie(res, buildCookieString(SESSION_COOKIE_NAME, '', 0, secure));
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getRequestBody(req) {
  let raw;
  try {
    raw = req ? req.body : undefined;
  } catch {
    throw createHttpError('Invalid JSON request body.', 400, 'INVALID_BODY');
  }

  if (raw === undefined || raw === null) {
    return {};
  }

  if (Buffer.isBuffer(raw)) {
    if (raw.length > MAX_REQUEST_BODY_BYTES) {
      throw createHttpError('Request body exceeds maximum allowed size.', 400, 'INVALID_BODY');
    }
    throw createHttpError('Invalid JSON request body.', 400, 'INVALID_BODY');
  }

  let parsed = raw;
  if (typeof raw === 'string') {
    if (Buffer.byteLength(raw, 'utf8') > MAX_REQUEST_BODY_BYTES) {
      throw createHttpError('Request body exceeds maximum allowed size.', 400, 'INVALID_BODY');
    }
    if (!raw.trim()) {
      return {};
    }
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw createHttpError('Invalid JSON request body.', 400, 'INVALID_BODY');
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Buffer.isBuffer(parsed)) {
    throw createHttpError('Invalid JSON request body.', 400, 'INVALID_BODY');
  }

  const proto = Object.getPrototypeOf(parsed);
  if (proto !== Object.prototype && proto !== null) {
    throw createHttpError('Invalid JSON request body.', 400, 'INVALID_BODY');
  }

  return parsed;
}

function addOriginFromEnv(allowedOrigins, rawValue) {
  const trimmed = cleanEnvValue(rawValue);
  if (!trimmed) return;
  try {
    const normalized = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? new URL(trimmed)
      : new URL(`https://${trimmed}`);
    if (
      normalized.protocol === 'https:' ||
      (normalized.protocol === 'http:' && isLocalhostHostname(normalized.hostname.toLowerCase()))
    ) {
      allowedOrigins.add(normalized.origin);
    }
  } catch {
    // Ignore malformed Vercel environment URL
  }
}

function buildAllowedOrigins(req, config = getConfig()) {
  const allowedOrigins = new Set([config.redirectOrigin]);

  addOriginFromEnv(allowedOrigins, process.env.VERCEL_URL);
  addOriginFromEnv(allowedOrigins, process.env.VERCEL_BRANCH_URL);
  addOriginFromEnv(allowedOrigins, process.env.VERCEL_PROJECT_PRODUCTION_URL);

  const hostHeader = req && req.headers ? req.headers.host : undefined;
  if (config.isLocalhost && typeof hostHeader === 'string' && hostHeader.trim()) {
    try {
      const hostUrl = new URL(`http://${hostHeader.trim()}`);
      if (isLocalhostHostname(hostUrl.hostname.toLowerCase())) {
        allowedOrigins.add(hostUrl.origin);
      }
    } catch {
      // Ignore malformed Host header
    }
  }

  return allowedOrigins;
}

function assertSameOrigin(req) {
  const allowedOrigins = buildAllowedOrigins(req);
  const headers = (req && req.headers) || {};
  const originHeader = headers.origin;

  if (originHeader !== undefined && originHeader !== '') {
    if (originHeader === 'null') {
      throw createHttpError('Cross-origin request rejected.', 403, 'ORIGIN_REJECTED');
    }
    let parsedOrigin;
    try {
      parsedOrigin = new URL(originHeader);
    } catch {
      throw createHttpError('Invalid request origin.', 403, 'ORIGIN_REJECTED');
    }
    if (!allowedOrigins.has(parsedOrigin.origin)) {
      throw createHttpError('Cross-origin request rejected.', 403, 'ORIGIN_REJECTED');
    }
    return;
  }

  const secFetchSite = typeof headers['sec-fetch-site'] === 'string'
    ? headers['sec-fetch-site'].trim().toLowerCase()
    : '';
  if (secFetchSite === 'same-origin') {
    return;
  }

  const refererHeader = headers.referer;
  if (typeof refererHeader === 'string' && refererHeader.trim()) {
    let parsedReferer;
    try {
      parsedReferer = new URL(refererHeader);
    } catch {
      throw createHttpError('Cross-origin request rejected.', 403, 'ORIGIN_REJECTED');
    }
    if (allowedOrigins.has(parsedReferer.origin)) {
      return;
    }
  }

  throw createHttpError('Cross-origin request rejected.', 403, 'ORIGIN_REJECTED');
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (timedOut || (error && (error.name === 'AbortError' || error.name === 'TimeoutError'))) {
      throw createHttpError('Deriv took too long to respond. Please try again.', 504, 'UPSTREAM_TIMEOUT');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function readResponseContentType(response) {
  if (!response || !response.headers) return '';
  if (typeof response.headers.get === 'function') {
    return String(response.headers.get('content-type') || '').trim().toLowerCase();
  }
  const raw = response.headers['content-type'] || response.headers['Content-Type'] || '';
  return String(raw).trim().toLowerCase();
}

async function forwardDerivResponse(res, responseOrReq, reqOrResponse) {
  let response = responseOrReq;
  let req = reqOrResponse;
  if (
    responseOrReq &&
    typeof responseOrReq.text !== 'function' &&
    reqOrResponse &&
    typeof reqOrResponse.text === 'function'
  ) {
    req = responseOrReq;
    response = reqOrResponse;
  }

  const status = Number(response && response.status) || 502;
  if (status === 401) {
    clearSessionCookie(res, req);
  }

  const body = await response.text();
  if (typeof body !== 'string' || Buffer.byteLength(body, 'utf8') > MAX_UPSTREAM_BODY_BYTES) {
    return sendJson(res, 502, {
      error: 'Deriv returned an unexpected response size. Please try again.'
    });
  }

  const contentType = readResponseContentType(response);
  const isErrorResponse = typeof response.ok === 'boolean' ? !response.ok : status >= 400;

  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch {
    if (isErrorResponse && /^text\/plain(?:\s*;|$)/i.test(contentType)) {
      const safeText = body
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 240);
      return sendJson(res, status, {
        error: safeText || 'Deriv rejected the request.'
      });
    }
    return sendJson(res, 502, {
      error: 'Deriv returned an unexpected non-JSON response. Please try again.'
    });
  }

  return sendJson(res, status, parsed);
}

function publicErrorMessage(error, fallback) {
  if (error && error.code === 'CONFIG_ERROR') {
    console.error('[oauth-session] Configuration error:', error.message);
    return 'Deriv OAuth sign-in is not configured on this server.';
  }
  if (error && (error.code === 'INVALID_BODY' || error.status === 400)) {
    return error.message || 'Invalid JSON request body.';
  }
  if (error && error.status === 403) {
    return 'Cross-origin request rejected.';
  }
  if (error && (error.code === 'UPSTREAM_TIMEOUT' || error.status === 504)) {
    return 'Deriv took too long to respond. Please try again.';
  }
  return fallback || 'An unexpected error occurred.';
}

module.exports = {
  PKCE_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  appendSetCookie,
  assertSameOrigin,
  buildAllowedOrigins,
  cleanEnvValue,
  clearPkceCookie,
  clearSessionCookie,
  decryptPayload,
  encryptPayload,
  fetchWithTimeout,
  forwardDerivResponse,
  getConfig,
  getConfigDiagnostics,
  getKey,
  getPkceCookie,
  getRequestBody,
  getSession,
  isSecureCookie,
  normalizeHost,
  publicErrorMessage,
  readCookie,
  safeEqual,
  sendJson,
  setPkceCookie,
  setSessionCookie
};
