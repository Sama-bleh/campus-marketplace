const express = require('express');
const authController = require('../controllers/authController');

const router = express.Router();

// POST /api/auth/register -> authController.register
router.post('/register', authController.register);

// POST /api/auth/login -> authController.login
router.post('/login', authController.login);

module.exports = router;