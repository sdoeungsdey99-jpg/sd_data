const COOKIE_NAME = 'sd_auth_session';

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );

  const accept = String(req.headers.accept || '');
  if (accept.includes('application/json') || req.method === 'POST') {
    return res.status(200).json({ ok: true });
  }

  res.writeHead(302, { Location: '/login.html' });
  return res.end();
};
