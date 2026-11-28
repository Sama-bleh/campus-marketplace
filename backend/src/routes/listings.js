const express = require('express');
const listingsController = require('../controllers/listingsController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth); // EVERY route in this file needs a login

router.get('/', listingsController.list);      // ?q= search on title
router.get('/:id', listingsController.getOne); // one listing with description

module.exports = router;
