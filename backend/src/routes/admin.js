const express = require('express');
const adminController = require('../controllers/adminController');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth, requireRole('admin')); // Both guards added: logged in AND admin

router.get('/reports', adminController.listReports);
router.patch('/reports/:id', adminController.reviewReport);
router.get('/users', adminController.listUsers);
router.patch('/users/:id', adminController.setUserStatus);
router.patch('/users/:id/status', adminController.setUserStatus);

module.exports = router;