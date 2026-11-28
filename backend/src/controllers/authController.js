const authService = require('../services/authServices');

// Only these e-mail domains may register, placed in .env
function allowedDomains() {
  return (process.env.ALLOWED_EMAIL_DOMAINS || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
}

async function register(req, res) {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;

  // 1. Validation: check that the fields are present and valid. If not, return 400 with details.
  const errors = {};
  if (name.length < 2 || name.length > 80) errors.name = 'Name must be 2 to 80 characters.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid e-mail address.';
  } else if (!allowedDomains().includes(email.split('@')[1])) {
    errors.email = 'Only university e-mails can register.';
  }
  if (typeof password !== 'string' || password.length < 8 ||
      !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = 'Password must be at least 8 characters with a letter and a number.';
  }
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors },
    });
  }

  // 2. Call the service to register the user. If it fails, return 409 or 500 with details.
  try {
    const user = await authService.register({ name, email, password });
    return res.status(201).json({ user });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

async function login(req, res) {
  const body = req.body || {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body.password;

  // 1. Validation: check that the fields are present and valid. If not, return 400 with details.
  const errors = {};
  if (!email) errors.email = 'E-mail is required.';
  if (typeof password !== 'string' || password.length === 0) errors.password = 'Password is required.';
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors },
    });
  }

  // 2. Call the service to log in the user. If it fails, return 401, 403, or 500 with details.
  try {
    const result = await authService.login({ email, password });
    return res.status(200).json(result); // { token, user }
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    }
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

module.exports = { register, login };