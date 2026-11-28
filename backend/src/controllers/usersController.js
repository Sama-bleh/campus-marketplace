const authService = require('../services/authServices');

// GET /api/users/me  (requireAuth already checked the token and set req.user)
async function getMe(req, res) {
  try {
    const profile = await authService.getProfile(req.user.id);
    return res.status(200).json(profile);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

async function updateMe(req, res) {
  const body = req.body || {};
  const allowed = ['name', 'phone', 'faculty'];

  // Only these fields may be changed. Sending "role": "admin" is refused.
  const unknown = Object.keys(body).filter((key) => !allowed.includes(key));
  const errors = {};
  if (unknown.length > 0) errors.fields = `These fields cannot be changed: ${unknown.join(', ')}.`;
  if (Object.keys(body).length === 0) errors.fields = 'Send at least one of: name, phone, faculty.';
  if (body.name !== undefined && (typeof body.name !== 'string' || body.name.trim().length < 2 || body.name.trim().length > 80)) {
    errors.name = 'Name must be 2 to 80 characters.';
  }
  if (body.phone !== undefined && !/^\+?[0-9 ]{7,20}$/.test(String(body.phone))) {
    errors.phone = 'Phone must be 7-20 digits.';
  }
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors } });
  }

  try {
    const user = await authService.updateProfile(req.user.id, {
      name: body.name?.trim(), phone: body.phone, faculty: body.faculty?.trim(),
    });
    return res.status(200).json(user);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

module.exports = { getMe, updateMe };