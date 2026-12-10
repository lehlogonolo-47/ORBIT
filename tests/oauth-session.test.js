'use strict';

const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const oauthSession = require('../lib/oauth-session');
const startHandler = require('../api/oauth/start');
const exchangeHandler = require('../api/oauth/exchange');
const configHandler = require('../api/oauth/config');
const sessionHandler = require('../api/oauth/session');
const logoutHandler = require('../api/oauth/logout');
const accountsHandler = require('../api/deriv/accounts');
const otpHandler = require('../api/deriv/otp');

const VALID_SECRET = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const ORIGINAL_ENV = { ...process.env };
const ORIGINAL_FETCH = global.fetch;

function createMockRes() {
  const headers = new Map();
  return {
    statusCode: 200,
    body: undefined,
    ended: false,
    setHeader(name, value) {
      headers.set(name.toLowerCase(), value);
      return this;
    },
    getHeader(name) {
      return headers.get(name.toLowerCase());
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    send(payload) {
      this.body = payload;
      this.ended = true;
      return this;
    },
    end(payload) {
      if (payload !== undefined) {
        this.body = payload;
      }
      this.ended = true;
      return this;
    },
    json() {
      return JSON.parse(this.body);
    }
  };
}

function getSetCookies(res) {
  const raw = res.getHeader('Set-Cookie');
  if (!raw) return [];
  return Array.isArray(raw) ? raw : [raw];
}

function extractCookiePair(setCookieHeader) {
  return String(setCookieHeader).split(';')[0];
}

function extractCookieValue(setCookieHeader, name) {
  const pair = extractCookiePair(setCookieHeader);
  const prefix = `${name}=`;
  assert.ok(pair.startsWith(prefix), `Expected cookie ${name}, got ${pair}`);
  return decodeURIComponent(pair.slice(prefix.length));
}

describe('OAuth Session & Mobile-Safe Auth Flow', () => {
  beforeEach(() => {
    process.env = {
      ...ORIGINAL_ENV,
      DERIV_CLIENT_ID: '12345',
      DERIV_REDIRECT_URI: 'https://orbit.example.com/',
      SESSION_SECRET: VALID_SECRET
    };
    delete process.env.VERCEL_URL;
    delete process.env.VERCEL_BRANCH_URL;
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    global.fetch = ORIGINAL_FETCH;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
    global.fetch = ORIGINAL_FETCH;
  });

  describe('GET /api/oauth/start', () => {
    it('rejects non-GET methods with 405', () => {
      const res = createMockRes();
      startHandler({ method: 'POST', headers: {} }, res);
      assert.equal(res.statusCode, 405);
      assert.equal(res.getHeader('Allow'), 'GET');
    });

    it('redirects unconfigured browser requests to /?oauth_error=not_configured and returns 503 for JSON', () => {
      delete process.env.DERIV_CLIENT_ID;

      const htmlRes = createMockRes();
      startHandler({ method: 'GET', headers: { accept: 'text/html,application/xhtml+xml' } }, htmlRes);
      assert.equal(htmlRes.statusCode, 302);
      assert.equal(htmlRes.getHeader('Location'), '/?oauth_error=not_configured');
      assert.equal(htmlRes.getHeader('Cache-Control'), 'no-store, max-age=0');

      const jsonRes = createMockRes();
      startHandler({ method: 'GET', headers: { accept: 'application/json' } }, jsonRes);
      assert.equal(jsonRes.statusCode, 503);
      assert.match(jsonRes.json().error, /not configured/i);
      assert.doesNotMatch(jsonRes.json().error, /SESSION_SECRET|DERIV_CLIENT_ID|DERIV_REDIRECT_URI/);
    });

    it('canonical-redirects mismatched hosts before setting PKCE cookie', () => {
      const res = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'preview-123.vercel.app', 'x-forwarded-proto': 'https' }
      }, res);

      assert.equal(res.statusCode, 302);
      assert.equal(res.getHeader('Location'), 'https://orbit.example.com/api/oauth/start');
      assert.equal(res.getHeader('Cache-Control'), 'no-store, max-age=0');
      assert.equal(getSetCookies(res).length, 0);
    });

    it('handles Host with default :443 port suffix without a redirect loop', () => {
      process.env.DERIV_REDIRECT_URI = 'https://orbit-mu-one-87.vercel.app/';

      const res = createMockRes();
      startHandler({
        method: 'GET',
        headers: {
          host: 'orbit-mu-one-87.vercel.app:443',
          'x-forwarded-proto': 'https'
        }
      }, res);

      assert.equal(res.statusCode, 302);
      const location = new URL(res.getHeader('Location'));
      assert.equal(location.origin, 'https://auth.deriv.com');
      assert.equal(location.pathname, '/oauth2/auth');
      assert.equal(getSetCookies(res).length, 1);
      assert.match(getSetCookies(res)[0], /^orbit_oauth_pkce=/);
    });

    it('sets encrypted orbit_oauth_pkce cookie, generates valid S256 challenge, and redirects to Deriv', () => {
      const res = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, res);

      assert.equal(res.statusCode, 302);
      assert.equal(res.getHeader('Cache-Control'), 'no-store, max-age=0');

      const cookies = getSetCookies(res);
      assert.equal(cookies.length, 1);
      const pkceCookie = cookies[0];
      assert.match(pkceCookie, /^orbit_oauth_pkce=/);
      assert.match(pkceCookie, /HttpOnly/);
      assert.match(pkceCookie, /SameSite=Lax/);
      assert.match(pkceCookie, /Max-Age=600/);
      assert.match(pkceCookie, /Secure/);

      const encryptedValue = extractCookieValue(pkceCookie, oauthSession.PKCE_COOKIE_NAME);
      const decrypted = oauthSession.decryptPayload(encryptedValue);
      assert.ok(decrypted);
      assert.ok(decrypted.state);
      assert.ok(decrypted.codeVerifier);
      assert.ok(decrypted.expiresAt > Date.now());

      const location = new URL(res.getHeader('Location'));
      assert.equal(location.origin, 'https://auth.deriv.com');
      assert.equal(location.pathname, '/oauth2/auth');
      assert.equal(location.searchParams.get('response_type'), 'code');
      assert.equal(location.searchParams.get('client_id'), '12345');
      assert.equal(location.searchParams.get('redirect_uri'), 'https://orbit.example.com/');
      assert.equal(location.searchParams.get('scope'), 'trade');
      assert.equal(location.searchParams.get('state'), decrypted.state);
      assert.equal(location.searchParams.get('code_challenge_method'), 'S256');

      const expectedChallenge = crypto
        .createHash('sha256')
        .update(decrypted.codeVerifier)
        .digest('base64url');
      assert.equal(location.searchParams.get('code_challenge'), expectedChallenge);
    });
  });

  describe('POST /api/oauth/exchange', () => {
    it('validates cookie state, clears orbit_oauth_pkce, and sets orbit_deriv_session in the same response', async () => {
      const startRes = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes);

      const pkceCookieHeader = extractCookiePair(getSetCookies(startRes)[0]);
      const authUrl = new URL(startRes.getHeader('Location'));
      const state = authUrl.searchParams.get('state');
      const pkcePayload = oauthSession.decryptPayload(
        extractCookieValue(getSetCookies(startRes)[0], oauthSession.PKCE_COOKIE_NAME)
      );

      let capturedBody = null;
      global.fetch = async (url, options) => {
        assert.equal(url, 'https://auth.deriv.com/oauth2/token');
        capturedBody = new URLSearchParams(options.body.toString());
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ access_token: 'deriv-access-token', expires_in: 3600 })
        };
      };

      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com',
          cookie: pkceCookieHeader
        },
        body: { code: 'auth-code-123', state }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 200);
      assert.deepEqual(exchangeRes.json(), { authenticated: true });
      assert.equal(capturedBody.get('code_verifier'), pkcePayload.codeVerifier);
      assert.equal(capturedBody.get('code'), 'auth-code-123');

      const cookies = getSetCookies(exchangeRes);
      assert.equal(cookies.length, 2, 'Both cleared PKCE cookie and new session cookie must be preserved');
      assert.ok(cookies.some((c) => c.startsWith('orbit_oauth_pkce=;') && c.includes('Max-Age=0')));
      const sessionCookie = cookies.find((c) => c.startsWith('orbit_deriv_session='));
      assert.ok(sessionCookie);
      assert.match(sessionCookie, /Max-Age=3540/);
      assert.match(sessionCookie, /HttpOnly/);
      assert.match(sessionCookie, /Secure/);

      const session = oauthSession.getSession({
        headers: { cookie: extractCookiePair(sessionCookie) }
      });
      assert.equal(session.token, 'deriv-access-token');
    });

    it('rejects mismatched state with pkce_mismatch and clears PKCE cookie', async () => {
      const startRes = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes);

      const pkceCookieHeader = extractCookiePair(getSetCookies(startRes)[0]);
      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com',
          cookie: pkceCookieHeader
        },
        body: { code: 'auth-code-123', state: 'wrong-state' }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 400);
      assert.equal(exchangeRes.json().code, 'pkce_mismatch');
      const cookies = getSetCookies(exchangeRes);
      assert.equal(cookies.length, 1);
      assert.ok(cookies[0].startsWith('orbit_oauth_pkce=;') && cookies[0].includes('Max-Age=0'));
    });

    it('rejects missing PKCE cookie with pkce_missing even when codeVerifier is supplied in the body', async () => {
      const verifier = 'a'.repeat(64);
      let fetchCalled = false;
      global.fetch = async () => {
        fetchCalled = true;
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ access_token: 'should-not-happen', expires_in: 1800 })
        };
      };

      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com'
        },
        body: { code: 'auth-code-123', state: 'some-state', codeVerifier: verifier }
      }, exchangeRes);

      assert.equal(fetchCalled, false);
      assert.equal(exchangeRes.statusCode, 400);
      assert.equal(exchangeRes.json().code, 'pkce_missing');
    });

    it('rejects oversized (>512 chars) or missing state when PKCE cookie is present', async () => {
      const startRes = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes);

      const pkceCookieHeader = extractCookiePair(getSetCookies(startRes)[0]);
      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com',
          cookie: pkceCookieHeader
        },
        body: { code: 'auth-code-123', state: 'x'.repeat(513) }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 400);
      assert.equal(exchangeRes.json().code, 'pkce_mismatch');
    });

    it('returns 400 when request body getter throws malformed JSON error', async () => {
      const req = {
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com'
        }
      };
      Object.defineProperty(req, 'body', {
        get() {
          throw new SyntaxError('Unexpected token in JSON');
        }
      });

      const exchangeRes = createMockRes();
      await exchangeHandler(req, exchangeRes);
      assert.equal(exchangeRes.statusCode, 400);
      assert.match(exchangeRes.json().error, /Invalid JSON request body/i);
    });

    it('handles non-JSON upstream error responses without throwing SyntaxError', async () => {
      const startRes = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes);

      const pkceCookieHeader = extractCookiePair(getSetCookies(startRes)[0]);
      const state = new URL(startRes.getHeader('Location')).searchParams.get('state');

      global.fetch = async () => ({
        ok: false,
        status: 502,
        text: async () => '<html><body>Bad Gateway</body></html>'
      });

      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com',
          cookie: pkceCookieHeader
        },
        body: { code: 'auth-code-123', state }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 502);
      assert.match(exchangeRes.json().error, /unexpected response/i);
    });
  });

  describe('assertSameOrigin', () => {
    it('rejects spoofed X-Forwarded-Host and cross-origin Origin headers', () => {
      assert.throws(
        () => oauthSession.assertSameOrigin({
          headers: {
            origin: 'https://evil.example.com',
            'x-forwarded-host': 'evil.example.com',
            host: 'orbit.example.com'
          }
        }),
        (err) => err.status === 403
      );

      assert.throws(
        () => oauthSession.assertSameOrigin({
          headers: {
            'x-forwarded-host': 'orbit.example.com',
            referer: 'https://evil.example.com/page'
          }
        }),
        (err) => err.status === 403
      );

      assert.throws(
        () => oauthSession.assertSameOrigin({
          headers: {
            origin: 'null'
          }
        }),
        (err) => err.status === 403
      );
    });

    it('accepts matching Origin including VERCEL_URL, VERCEL_BRANCH_URL, and VERCEL_PROJECT_PRODUCTION_URL', () => {
      process.env.VERCEL_URL = 'orbit-preview-abc.vercel.app';
      process.env.VERCEL_BRANCH_URL = 'orbit-git-fix-branch.vercel.app';
      process.env.VERCEL_PROJECT_PRODUCTION_URL = 'orbit-prod.vercel.app';

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit.example.com' }
      }));

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit-preview-abc.vercel.app' }
      }));

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit-git-fix-branch.vercel.app' }
      }));

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit-prod.vercel.app' }
      }));
    });

    it('accepts missing Origin when Sec-Fetch-Site is same-origin or Referer matches (mobile WebView)', () => {
      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { 'sec-fetch-site': 'same-origin' }
      }));

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { referer: 'https://orbit.example.com/callback?code=123' }
      }));

      assert.throws(
        () => oauthSession.assertSameOrigin({ headers: {} }),
        (err) => err.status === 403
      );
    });

    it('allows localhost origins matching req.headers.host only when configured for localhost', () => {
      process.env.DERIV_REDIRECT_URI = 'http://localhost:3000/';

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: {
          origin: 'http://127.0.0.1:4173',
          host: '127.0.0.1:4173'
        }
      }));

      assert.throws(
        () => oauthSession.assertSameOrigin({
          headers: {
            origin: 'http://127.0.0.1:9999',
            host: 'localhost:3000'
          }
        }),
        (err) => err.status === 403
      );
    });
  });

  describe('GET /api/oauth/session', () => {
    it('returns 200 with { authenticated: false } when no session cookie is present', () => {
      const res = createMockRes();
      sessionHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.json(), { authenticated: false });
    });

    it('returns 200 with authenticated: true, numeric future expiresAt, and no token leak when session cookie is valid', () => {
      const cookieRes = createMockRes();
      oauthSession.setSessionCookie(
        cookieRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'secret-deriv-token-xyz',
        3600
      );
      const sessionCookieHeader = extractCookiePair(getSetCookies(cookieRes)[0]);

      const before = Date.now();
      const res = createMockRes();
      sessionHandler({
        method: 'GET',
        headers: { cookie: sessionCookieHeader }
      }, res);

      assert.equal(res.statusCode, 200);
      const payload = res.json();
      assert.equal(payload.authenticated, true);
      assert.equal(typeof payload.expiresAt, 'number');
      assert.ok(payload.expiresAt > before);
      assert.equal('token' in payload, false);
      assert.doesNotMatch(res.body, /secret-deriv-token-xyz/);
    });

    it('returns 200 with { authenticated: false } when session cookie is expired', () => {
      const expiredCookie = oauthSession.encryptPayload({
        token: 'expired-deriv-token',
        expiresAt: Date.now() - 1000
      });

      const res = createMockRes();
      sessionHandler({
        method: 'GET',
        headers: { cookie: `orbit_deriv_session=${encodeURIComponent(expiredCookie)}` }
      }, res);

      assert.equal(res.statusCode, 200);
      assert.deepEqual(res.json(), { authenticated: false });
    });
  });

  describe('getSession and SESSION_SECRET handling', () => {
    it('throws CONFIG_ERROR when SESSION_SECRET is invalid or missing instead of returning null', () => {
      delete process.env.SESSION_SECRET;
      assert.throws(
        () => oauthSession.getSession({ headers: {} }),
        (err) => err.code === 'CONFIG_ERROR'
      );

      process.env.SESSION_SECRET = 'not-valid-hex';
      assert.throws(
        () => oauthSession.getSession({ headers: { cookie: 'orbit_deriv_session=abc' } }),
        (err) => err.code === 'CONFIG_ERROR'
      );

      process.env.SESSION_SECRET = '0'.repeat(64);
      assert.throws(
        () => oauthSession.getKey(),
        (err) => err.code === 'CONFIG_ERROR'
      );

      process.env.SESSION_SECRET = 'f'.repeat(64);
      assert.throws(
        () => oauthSession.getKey(),
        (err) => err.code === 'CONFIG_ERROR'
      );

      const sessionRes = createMockRes();
      sessionHandler({ method: 'GET', headers: {} }, sessionRes);
      assert.equal(sessionRes.statusCode, 503);
      assert.equal(sessionRes.json().authenticated, false);
      assert.doesNotMatch(sessionRes.json().error, /SESSION_SECRET/);
    });

    it('returns null for tampered or expired cookies when SESSION_SECRET is valid', () => {
      assert.equal(
        oauthSession.getSession({ headers: { cookie: 'orbit_deriv_session=tampered_value' } }),
        null
      );

      const expiredCookie = oauthSession.encryptPayload({
        token: 'abc',
        expiresAt: Date.now() - 1000
      });
      assert.equal(
        oauthSession.getSession({ headers: { cookie: `orbit_deriv_session=${encodeURIComponent(expiredCookie)}` } }),
        null
      );
    });
  });

  describe('setSessionCookie', () => {
    it('omits Secure on localhost HTTP and includes Secure on HTTPS', () => {
      process.env.DERIV_REDIRECT_URI = 'http://localhost:3000/';
      const localRes = createMockRes();
      oauthSession.setSessionCookie(
        localRes,
        { headers: { host: 'localhost:3000' } },
        'local-token',
        3600
      );
      const localCookie = getSetCookies(localRes)[0];
      assert.doesNotMatch(localCookie, /;\s*Secure\b/);
      assert.match(localCookie, /Max-Age=3540/);

      process.env.DERIV_REDIRECT_URI = 'https://orbit.example.com/';
      const prodRes = createMockRes();
      oauthSession.setSessionCookie(
        prodRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'prod-token',
        3600
      );
      const prodCookie = getSetCookies(prodRes)[0];
      assert.match(prodCookie, /;\s*Secure\b/);
    });

    it('does not produce Max-Age=0 for short-lived tokens and throws for non-positive expiresIn', () => {
      const shortRes = createMockRes();
      oauthSession.setSessionCookie(
        shortRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'short-token',
        45
      );
      assert.match(getSetCookies(shortRes)[0], /Max-Age=45\b/);

      const subSecondRes = createMockRes();
      oauthSession.setSessionCookie(
        subSecondRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'tiny-token',
        0.5
      );
      assert.match(getSetCookies(subSecondRes)[0], /Max-Age=1\b/);

      assert.throws(() => {
        oauthSession.setSessionCookie(createMockRes(), { headers: {} }, 'bad-token', 0);
      });
    });

    it('includes explicit Expires GMT date on setSessionCookie and epoch Expires on clearSessionCookie', () => {
      const beforeSec = Math.floor(Date.now() / 1000);
      const setRes = createMockRes();
      oauthSession.setSessionCookie(
        setRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'persist-token',
        3600
      );
      const afterSec = Math.ceil(Date.now() / 1000);

      const setCookie = getSetCookies(setRes)[0];
      assert.match(setCookie, /Max-Age=3540\b/);
      const expiresMatch = setCookie.match(/;\s*Expires=([^;]+GMT)\b/);
      assert.ok(expiresMatch, `Expected GMT Expires attribute in: ${setCookie}`);
      const expiresEpochSec = Math.floor(Date.parse(expiresMatch[1]) / 1000);
      assert.ok(Number.isFinite(expiresEpochSec));
      assert.ok(expiresEpochSec >= beforeSec + 3540 && expiresEpochSec <= afterSec + 3540);

      const clearRes = createMockRes();
      oauthSession.clearSessionCookie(
        clearRes,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      const clearCookie = getSetCookies(clearRes)[0];
      assert.match(clearCookie, /Max-Age=0\b/);
      assert.match(clearCookie, /Expires=Thu, 01 Jan 1970 00:00:00 GMT\b/);
    });
  });

  describe('Other API handlers', () => {
    it('config and logout endpoints return expected status codes and clear both cookies', () => {
      const cfgRes = createMockRes();
      configHandler({ method: 'GET', headers: {} }, cfgRes);
      assert.equal(cfgRes.statusCode, 200);
      assert.deepEqual(cfgRes.json(), {
        enabled: true,
        clientId: '12345',
        redirectUri: 'https://orbit.example.com/',
        startUrl: '/api/oauth/start'
      });

      const logoutRes = createMockRes();
      logoutHandler({
        method: 'POST',
        headers: { origin: 'https://orbit.example.com' }
      }, logoutRes);
      assert.equal(logoutRes.statusCode, 200);
      assert.deepEqual(logoutRes.json(), { authenticated: false });
      const cleared = getSetCookies(logoutRes);
      assert.equal(cleared.length, 2);
      assert.ok(cleared.some((c) => c.startsWith('orbit_deriv_session=;') && c.includes('Max-Age=0')));
      assert.ok(cleared.some((c) => c.startsWith('orbit_oauth_pkce=;') && c.includes('Max-Age=0')));
    });

    it('accounts and otp handlers map upstream timeout to 504', async () => {
      const resCookie = createMockRes();
      oauthSession.setSessionCookie(
        resCookie,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'tok-123',
        3600
      );
      const cookieHeader = extractCookiePair(getSetCookies(resCookie)[0]);

      global.fetch = async () => {
        const err = new Error('aborted');
        err.name = 'AbortError';
        throw err;
      };

      const accRes = createMockRes();
      await accountsHandler({
        method: 'GET',
        headers: { cookie: cookieHeader }
      }, accRes);
      assert.equal(accRes.statusCode, 504);

      const otpRes = createMockRes();
      await otpHandler({
        method: 'POST',
        headers: { origin: 'https://orbit.example.com', cookie: cookieHeader },
        body: { accountId: 'CR12345' }
      }, otpRes);
      assert.equal(otpRes.statusCode, 504);
    });

    it('otp handler returns 400 on INVALID_BODY and clears session on upstream 401', async () => {
      const resCookie = createMockRes();
      oauthSession.setSessionCookie(
        resCookie,
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } },
        'tok-123',
        3600
      );
      const cookieHeader = extractCookiePair(getSetCookies(resCookie)[0]);

      const badReq = {
        method: 'POST',
        headers: { origin: 'https://orbit.example.com', cookie: cookieHeader }
      };
      Object.defineProperty(badReq, 'body', {
        get() {
          throw new SyntaxError('Malformed JSON');
        }
      });
      const badOtpRes = createMockRes();
      await otpHandler(badReq, badOtpRes);
      assert.equal(badOtpRes.statusCode, 400);
      assert.match(badOtpRes.json().error, /Invalid JSON request body/i);

      global.fetch = async () => ({
        ok: false,
        status: 401,
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () => JSON.stringify({ error: 'Token expired' })
      });

      const expiredAccRes = createMockRes();
      await accountsHandler({
        method: 'GET',
        headers: { cookie: cookieHeader, host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, expiredAccRes);
      assert.equal(expiredAccRes.statusCode, 401);
      assert.equal(expiredAccRes.getHeader('Content-Type'), 'application/json; charset=utf-8');
      assert.ok(
        getSetCookies(expiredAccRes).some((c) => c.startsWith('orbit_deriv_session=;') && c.includes('Max-Age=0'))
      );

      const expiredOtpRes = createMockRes();
      await otpHandler({
        method: 'POST',
        headers: { origin: 'https://orbit.example.com', cookie: cookieHeader, host: 'orbit.example.com', 'x-forwarded-proto': 'https' },
        body: { accountId: 'CR12345' }
      }, expiredOtpRes);
      assert.equal(expiredOtpRes.statusCode, 401);
      assert.ok(
        getSetCookies(expiredOtpRes).some((c) => c.startsWith('orbit_deriv_session=;') && c.includes('Max-Age=0'))
      );
    });
  });

  describe('getRequestBody hardening', () => {
    it('rejects malformed JSON getter errors, arrays, Buffers, and >16 KB bodies with 400 INVALID_BODY', () => {
      const getterReq = {};
      Object.defineProperty(getterReq, 'body', {
        get() {
          throw new SyntaxError('Unexpected end of JSON input');
        }
      });
      assert.throws(
        () => oauthSession.getRequestBody(getterReq),
        (err) => err.status === 400 && err.code === 'INVALID_BODY' && err.message === 'Invalid JSON request body.'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: '{not-json' }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: [1, 2, 3] }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: '[1,2,3]' }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: Buffer.from('{"a":1}') }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: JSON.stringify({ data: 'x'.repeat(16385) }) }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.throws(
        () => oauthSession.getRequestBody({ body: Buffer.alloc(16385, 65) }),
        (err) => err.status === 400 && err.code === 'INVALID_BODY'
      );

      assert.deepEqual(oauthSession.getRequestBody({ body: '{"code":"ok"}' }), { code: 'ok' });
    });
  });

  describe('forwardDerivResponse hardening', () => {
    it('converts non-JSON HTML upstream responses to 502 application/json and caps at 512 KB', async () => {
      const htmlRes = createMockRes();
      await oauthSession.forwardDerivResponse(
        htmlRes,
        {
          status: 503,
          headers: new Headers({ 'content-type': 'text/html' }),
          text: async () => '<html><body>WAF Challenge</body></html>'
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(htmlRes.statusCode, 502);
      assert.equal(htmlRes.getHeader('Content-Type'), 'application/json; charset=utf-8');
      assert.equal(htmlRes.getHeader('Cache-Control'), 'no-store, max-age=0');
      assert.match(htmlRes.json().error, /non-JSON response/i);

      const bigRes = createMockRes();
      await oauthSession.forwardDerivResponse(
        bigRes,
        {
          status: 200,
          headers: new Headers({ 'content-type': 'application/json' }),
          text: async () => JSON.stringify({ data: 'a'.repeat(524289) })
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(bigRes.statusCode, 502);
      assert.equal(bigRes.getHeader('Content-Type'), 'application/json; charset=utf-8');
    });

    it('clears orbit_deriv_session on upstream 401 and forwards valid JSON with application/json', async () => {
      const res401 = createMockRes();
      await oauthSession.forwardDerivResponse(
        res401,
        {
          status: 401,
          headers: new Headers({ 'content-type': 'text/plain' }),
          text: async () => JSON.stringify({ error: 'unauthorized' })
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(res401.statusCode, 401);
      assert.equal(res401.getHeader('Content-Type'), 'application/json; charset=utf-8');
      assert.equal(res401.getHeader('Cache-Control'), 'no-store, max-age=0');
      assert.deepEqual(res401.json(), { error: 'unauthorized' });
      const cookies = getSetCookies(res401);
      assert.equal(cookies.length, 1);
      assert.ok(cookies[0].startsWith('orbit_deriv_session=;') && cookies[0].includes('Max-Age=0'));
    });

    it('forwards upstream 401 text/plain errors as sanitized 401 JSON while clearing session cookie', async () => {
      const res401Text = createMockRes();
      await oauthSession.forwardDerivResponse(
        res401Text,
        {
          status: 401,
          ok: false,
          headers: new Headers({ 'content-type': 'text/plain; charset=utf-8' }),
          text: async () => 'Invalid token format\r\n\t\x00'
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(res401Text.statusCode, 401);
      assert.equal(res401Text.getHeader('Content-Type'), 'application/json; charset=utf-8');
      assert.deepEqual(res401Text.json(), { error: 'Invalid token format' });
      const cookies = getSetCookies(res401Text);
      assert.equal(cookies.length, 1);
      assert.ok(cookies[0].startsWith('orbit_deriv_session=;') && cookies[0].includes('Max-Age=0'));

      const res200Text = createMockRes();
      await oauthSession.forwardDerivResponse(
        res200Text,
        {
          status: 200,
          ok: true,
          headers: new Headers({ 'content-type': 'text/plain; charset=utf-8' }),
          text: async () => 'Unexpected plain body'
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(res200Text.statusCode, 502);
      assert.match(res200Text.json().error, /non-JSON response/i);

      const res400Svg = createMockRes();
      await oauthSession.forwardDerivResponse(
        res400Svg,
        {
          status: 400,
          ok: false,
          headers: new Headers({ 'content-type': 'image/svg+xml' }),
          text: async () => '<svg></svg>'
        },
        { headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' } }
      );
      assert.equal(res400Svg.statusCode, 502);
      assert.match(res400Svg.json().error, /non-JSON response/i);
    });
  });

  describe('cleanEnvValue, diagnostics, fallbacks, and optional client_secret', () => {
    it('trims whitespace and strips wrapping single or double quotes in cleanEnvValue and getConfig', () => {
      assert.equal(oauthSession.cleanEnvValue('  "12345"  '), '12345');
      assert.equal(oauthSession.cleanEnvValue(" 'https://orbit.example.com/' "), 'https://orbit.example.com/');
      assert.equal(oauthSession.cleanEnvValue(undefined), '');
      assert.equal(oauthSession.cleanEnvValue(null), '');

      process.env.DERIV_CLIENT_ID = '  "99887"  ';
      process.env.DERIV_REDIRECT_URI = " 'orbit-mu-one-87.vercel.app/' ";
      process.env.DERIV_CLIENT_SECRET = '  "super-secret-value"  ';

      const cfg = oauthSession.getConfig();
      assert.equal(cfg.clientId, '99887');
      assert.equal(cfg.redirectUri, 'https://orbit-mu-one-87.vercel.app/');
      assert.equal(cfg.clientSecret, 'super-secret-value');
      assert.equal(cfg.redirectOrigin, 'https://orbit-mu-one-87.vercel.app');

      process.env.DERIV_REDIRECT_URI = 'localhost:3000/';
      const localCfg = oauthSession.getConfig();
      assert.equal(localCfg.redirectUri, 'http://localhost:3000/');
      assert.equal(localCfg.isLocalhost, true);
    });

    it('falls back to VERCEL_PROJECT_PRODUCTION_URL when DERIV_REDIRECT_URI is empty', () => {
      delete process.env.DERIV_REDIRECT_URI;
      process.env.VERCEL_PROJECT_PRODUCTION_URL = 'orbit-mu-one-87.vercel.app';

      const cfg = oauthSession.getConfig();
      assert.equal(cfg.redirectUri, 'https://orbit-mu-one-87.vercel.app/');
      assert.equal(cfg.redirectOrigin, 'https://orbit-mu-one-87.vercel.app');

      const diag = oauthSession.getConfigDiagnostics();
      assert.deepEqual(diag, {
        hasClientId: true,
        hasRedirectUri: true,
        hasSessionSecret: true,
        reason: null
      });
    });

    it('supports >=32 char non-hex passphrases via SHA-256 while rejecting short or repeated-char secrets', () => {
      process.env.SESSION_SECRET = 'orbit-passphrase-that-is-longer-than-32-chars!';
      const key = oauthSession.getKey();
      assert.equal(key.length, 32);

      const encrypted = oauthSession.encryptPayload({ ok: true });
      assert.deepEqual(oauthSession.decryptPayload(encrypted), { ok: true });

      process.env.SESSION_SECRET = 'x'.repeat(32);
      assert.throws(() => oauthSession.getKey(), (err) => err.code === 'CONFIG_ERROR');

      process.env.SESSION_SECRET = 'short-secret';
      assert.throws(() => oauthSession.getKey(), (err) => err.code === 'CONFIG_ERROR');
    });

    it('returns safe non-secret diagnostics on GET /api/oauth/config 503', () => {
      delete process.env.DERIV_CLIENT_ID;
      let res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.deepEqual(res.json().diagnostics, {
        hasClientId: false,
        hasRedirectUri: true,
        hasSessionSecret: true,
        reason: 'missing_client_id'
      });

      process.env.DERIV_CLIENT_ID = 'secret-client-id-value';
      delete process.env.DERIV_REDIRECT_URI;
      res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.deepEqual(res.json().diagnostics, {
        hasClientId: true,
        hasRedirectUri: false,
        hasSessionSecret: true,
        reason: 'missing_redirect_uri'
      });
      assert.doesNotMatch(res.body, /secret-client-id-value/);

      process.env.DERIV_REDIRECT_URI = 'https://orbit.example.com/#connection';
      res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.json().diagnostics.reason, 'redirect_has_fragment');

      process.env.DERIV_REDIRECT_URI = 'https://orbit.example.com/#';
      res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.json().diagnostics.reason, 'redirect_has_fragment');

      process.env.DERIV_REDIRECT_URI = 'ftp://orbit.example.com/';
      res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.json().diagnostics.reason, 'invalid_redirect_uri');

      process.env.DERIV_REDIRECT_URI = 'https://orbit.example.com/';
      process.env.SESSION_SECRET = 'too-short';
      res = createMockRes();
      configHandler({ method: 'GET', headers: {} }, res);
      assert.equal(res.statusCode, 503);
      assert.equal(res.json().diagnostics.reason, 'invalid_session_secret');
      assert.doesNotMatch(res.body, /too-short/);
    });

    it('forwards client_secret in POST /api/oauth/exchange only when DERIV_CLIENT_SECRET is set', async () => {
      const startRes = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes);

      const pkceCookieHeader = extractCookiePair(getSetCookies(startRes)[0]);
      const state = new URL(startRes.getHeader('Location')).searchParams.get('state');

      let capturedWithoutSecret = null;
      global.fetch = async (url, options) => {
        capturedWithoutSecret = new URLSearchParams(options.body.toString());
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ access_token: 'tok-no-secret', expires_in: 3600 })
        };
      };

      const res1 = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: { origin: 'https://orbit.example.com', host: 'orbit.example.com', cookie: pkceCookieHeader },
        body: { code: 'code-1', state }
      }, res1);
      assert.equal(res1.statusCode, 200);
      assert.equal(capturedWithoutSecret.has('client_secret'), false);

      process.env.DERIV_CLIENT_SECRET = '  "deriv-app-secret"  ';
      const startRes2 = createMockRes();
      startHandler({
        method: 'GET',
        headers: { host: 'orbit.example.com', 'x-forwarded-proto': 'https' }
      }, startRes2);
      const pkceCookieHeader2 = extractCookiePair(getSetCookies(startRes2)[0]);
      const state2 = new URL(startRes2.getHeader('Location')).searchParams.get('state');

      let capturedWithSecret = null;
      global.fetch = async (url, options) => {
        capturedWithSecret = new URLSearchParams(options.body.toString());
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ access_token: 'tok-with-secret', expires_in: 3600 })
        };
      };

      const res2 = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: { origin: 'https://orbit.example.com', host: 'orbit.example.com', cookie: pkceCookieHeader2 },
        body: { code: 'code-2', state: state2 }
      }, res2);
      assert.equal(res2.statusCode, 200);
      assert.equal(capturedWithSecret.get('client_secret'), 'deriv-app-secret');
    });
  });
});
