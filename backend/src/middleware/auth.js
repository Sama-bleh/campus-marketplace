const jwt = require('jsonwebtoken');
const sql = require('../db');
const verifyTurnstile = require('../middleware/turnstile');

const fail = (res, status, code, message) => res.status(status).json({ error: { code, message } });

// Guard 1: is the user logged in?
async function requireAuth(req, res, next) {
  // 1. The token comes in the header:  Authorization: Bearer eyJhbGci...
  const [scheme, token] = (req.get('Authorization') || '').split(' ');
  if (scheme !== 'Bearer' || !token) return fail(res, 401, 'AUTH_REQUIRED', 'Please log in.');

  // 2. Is the token real (our signature) and not expired?
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    if (error.name === 'TokenExpiredError') return fail(res, 401, 'TOKEN_EXPIRED', 'Session expired. Log in again.');
    return fail(res, 401, 'INVALID_TOKEN', 'Invalid token.');
  }

  // 3. Does the user still exist, and are they still active?
  try {
    const rows = await sql`SELECT id, name, email, role, status FROM users WHERE id = ${payload.sub}`;
    const user = rows[0];
    if (!user) return fail(res, 401, 'INVALID_TOKEN', 'This account no longer exists.');
    if (user.status === 'suspended') return fail(res, 403, 'ACCOUNT_SUSPENDED', 'Your account is suspended.');

    req.user = user; // 4. Hand the user to the controller
    next();          // 5. "You may pass"
  } catch (error) {
    console.error(error);
    return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong.');
  }
}

// Guard 2: is the user an admin? (always used AFTER requireAuth)
function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) return fail(res, 403, 'FORBIDDEN', 'You are not allowed to do this.');
    next();
  };
}

module.exports = { requireAuth, requireRole };