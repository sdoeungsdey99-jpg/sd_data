const PUBLIC_PATHS = new Set([
  '/login.html',
  '/api/login',
  '/api/logout',
  '/favicon.ico',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png',
  '/bostar-logo.png',
  '/bostar-gold-crest.png',
  '/apple-touch-icon.png'
]);

const COOKIE_NAME = 'sd_auth_session';

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function verifySessionToken(token, secret) {
  if (!token || !secret) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;

  const expiresStr = token.slice(0, dotIdx);
  const sigHex = token.slice(dotIdx + 1);
  const expiresAt = Number(expiresStr);
  if (!Number.isFinite(expiresAt) || Date.now() > expiresAt) {
    return false;
  }

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expectedBuf = await crypto.subtle.sign('HMAC', key, enc.encode(expiresStr));
  const expectedHex = toHex(expectedBuf);
  return timingSafeEqualStr(sigHex, expectedHex);
}

export const config = {
  matcher: ['/desktop', '/desktop/(.*)']
};

export default async function middleware(request) {
  const url = new URL(request.url);
  const { pathname, search } = url;

  if (PUBLIC_PATHS.has(pathname) || (pathname !== '/desktop' && !pathname.startsWith('/desktop/'))) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  const password = process.env.DASHBOARD_PASSWORD || '';
  const secret = process.env.DASHBOARD_AUTH_SECRET || password;

  // Fail closed if password is not configured in Vercel Environment Variables
  if (!password) {
    const loginUrl = new URL('/login.html?error=unconfigured', request.url);
    return Response.redirect(loginUrl, 302);
  }

  const cookies = parseCookies(request.headers.get('cookie'));
  const sessionToken = cookies[COOKIE_NAME];
  const isValid = await verifySessionToken(sessionToken, secret);

  if (isValid) {
    return new Response(null, { headers: { 'x-middleware-next': '1' } });
  }

  const nextPath = `${pathname}${search}`;
  const loginUrl = new URL('/login.html', request.url);
  if (nextPath && nextPath !== '/' && !nextPath.startsWith('/login.html')) {
    loginUrl.searchParams.set('next', nextPath);
  }
  return Response.redirect(loginUrl, 302);
}
