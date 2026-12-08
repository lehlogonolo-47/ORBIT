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

    it('rejects missing PKCE cookie and missing bodyVerifier with pkce_missing', async () => {
      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com'
        },
        body: { code: 'auth-code-123', state: 'some-state' }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 400);
      assert.equal(exchangeRes.json().code, 'pkce_missing');
    });

    it('supports backward-compatible bodyVerifier fallback when PKCE cookie is absent', async () => {
      const verifier = 'a'.repeat(64);
      global.fetch = async () => ({
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ access_token: 'fallback-token', expires_in: 1800 })
      });

      const exchangeRes = createMockRes();
      await exchangeHandler({
        method: 'POST',
        headers: {
          origin: 'https://orbit.example.com',
          host: 'orbit.example.com'
        },
        body: { code: 'auth-code-123', codeVerifier: verifier }
      }, exchangeRes);

      assert.equal(exchangeRes.statusCode, 200);
      assert.deepEqual(exchangeRes.json(), { authenticated: true });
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

    it('accepts matching Origin including VERCEL_URL', () => {
      process.env.VERCEL_URL = 'orbit-preview-abc.vercel.app';

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit.example.com' }
      }));

      assert.doesNotThrow(() => oauthSession.assertSameOrigin({
        headers: { origin: 'https://orbit-preview-abc.vercel.app' }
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
  });
});
