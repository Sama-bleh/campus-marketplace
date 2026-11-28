const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

async function verifyTurnstile(req, res, next) {
  const token = req.get('X-Turnstile-Token');
  if (!token) {
    return res.status(403).json({ error: { code: 'BOT_CHECK_FAILED', message: 'Please complete the "I am human" check.' } });
  }

  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // Fail CLOSED: if the secret is missing, block everyone instead of letting bots in
    console.error('TURNSTILE_SECRET_KEY is not set');
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }

  try {
    const response = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token }),
      signal: AbortSignal.timeout(5000), // don't wait more than 5 seconds for Cloudflare
    });
    const result = await response.json();
    if (!result.success) {
      return res.status(403).json({ error: { code: 'BOT_CHECK_FAILED', message: 'Bot check failed. Please try again.' } });
    }
    next(); // Cloudflare says it's a human → continue to register
  } catch (error) {
    console.error('Turnstile unreachable:', error.message);
    return res.status(502).json({ error: { code: 'BOT_CHECK_UNAVAILABLE', message: 'Bot check service not reachable. Try again.' } });
  }
}

module.exports = verifyTurnstile;