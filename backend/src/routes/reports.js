const express = require('express');
const reportsController = require('../controllers/reportsController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

router.post('/', reportsController.create); // report a listing with a reason

module.exports = router;
