const express = require('express');
const requestsController = require('../controllers/requestsController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth); // EVERY route in this file needs a login

router.post('/', requestsController.create);                    // buyer sends a request
router.get('/', requestsController.list);                       // ?type=sent|received
router.get('/:id', requestsController.getOne);                  // buyer or seller only
router.patch('/:id/status', requestsController.changeStatus);   // accept / decline / cancel
router.get('/:id/messages', requestsController.listMessages);   // read the thread
router.post('/:id/messages', requestsController.sendMessage);   // send a message

module.exports = router;
