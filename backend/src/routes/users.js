const express = require('express');
const usersController = require('../controllers/usersController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth); // EVERY route in this file needs a login

router.get('/me', usersController.getMe); //get user profile using token
router.patch('/me', usersController.updateMe); //update user profile using token
router.patch('/me/password', usersController.changePassword); //change user password

module.exports = router;