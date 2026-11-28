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

module.exports = { getMe };