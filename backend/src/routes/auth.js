const express = require('express');
const authController = require('../controllers/authController');
const { rateLimit } = require('../middleware/rateLimit');
const verifyTurnstile = require('../middleware/turnstile');

const loginLimiter = rateLimit({ max: 10, windowMs: 60 * 1000 });          // 10 per minute
const registerLimiter = rateLimit({ max: 5, windowMs: 10 * 60 * 1000 });   // 5 per 10 minutes

const router = express.Router();

// POST /api/auth/register -> authController.register
router.post('/register', registerLimiter, verifyTurnstile, authController.register);

// POST /api/auth/login -> authController.login
router.post('/login', loginLimiter, authController.login);

module.exports = router;