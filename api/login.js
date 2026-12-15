const crypto = require('crypto');

const COOKIE_NAME = 'sd_auth_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function safeEqual(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a || '')).digest();
  const hashB = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function signToken(expiresAtMs, secret) {
  const payload = String(expiresAtMs);
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const expectedPassword = process.env.DASHBOARD_PASSWORD || '';
  if (!expectedPassword) {
    return res.status(503).json({
      ok: false,
      error: 'មិនទាន់បានកំណត់ DASHBOARD_PASSWORD នៅក្នុង Vercel Environment Variables ទេ។'
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (_) {
      body = {};
    }
  }
  const password = body && typeof body.password === 'string' ? body.password : '';
  const existingSheetId = body && typeof body.existingSheetId === 'string' ? body.existingSheetId.trim() : '';
  const isDesktopTarget = Boolean(body && body.isDesktop === true);

  const isExistingMobileUser =
    !isDesktopTarget &&
    existingSheetId.length > 15 &&
    existingSheetId !== 'DEMO_MODE';

  if (!isExistingMobileUser && (!password || !safeEqual(password, expectedPassword))) {
    return res.status(401).json({
      ok: false,
      error: 'ពាក្យសម្ងាត់មិនត្រឹមត្រូវទេ! សូមព្យាយាមម្តងទៀត។'
    });
  }

  const secret = process.env.DASHBOARD_AUTH_SECRET || expectedPassword;
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const token = signToken(expiresAt, secret);
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';

  const cookieParts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSec}`
  ];
  if (isProd) {
    cookieParts.push('Secure');
  }

  res.setHeader('Set-Cookie', cookieParts.join('; '));
  return res.status(200).json({ ok: true });
};
