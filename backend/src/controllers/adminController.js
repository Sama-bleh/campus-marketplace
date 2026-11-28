const adminService = require('../services/adminServices');

// GET /api/admin/reports?status=open|actioned|dismissed
async function listReports(req, res) {
  const status = req.query.status || 'open';
  if (!['open', 'actioned', 'dismissed'].includes(status)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'status must be open, actioned or dismissed.' } });
  }
  try {
    return res.status(200).json(await adminService.listReports(status));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// patch /api/admin/reports/:id  (requireAuth already checked the token and set req.user)
async function reviewReport(req, res) {
  const { action, note } = req.body || {};
  const errors = {};
  if (!UUID.test(req.params.id)) errors.id = 'Report id must be a valid UUID.';
  if (!['dismiss', 'hide', 'remove'].includes(action)) errors.action = 'action must be dismiss, hide or remove.';
  if (note !== undefined && (typeof note !== 'string' || note.length > 500)) errors.note = 'Note must be at most 500 characters.';
  if (!['dismiss', 'hide', 'remove', 'suspend'].includes(action)) errors.action = 'action must be dismiss, hide, remove or suspend.';
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors } });
  }
  try {
    return res.status(200).json(await adminService.reviewReport(req.params.id, req.user.id, action, note));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

// GET /api/admin/users?q=&status=
async function listUsers(req, res) {
  const { q, status } = req.query;
  if (status && !['active', 'suspended'].includes(status)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'status must be active or suspended.' } });
  }
  try {
    return res.status(200).json(await adminService.listUsers({ q: q?.trim(), status }));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

// Patch /api/admin/users/:id  (requireAuth already checked the token and set req.user) 
// Change a user's status to "suspended" or "active", and cancel/hide their listings and requests if suspended
async function setUserStatus(req, res) {
  const { status, reason } = req.body || {};
  const errors = {};
  if (!UUID.test(req.params.id)) errors.id = 'User id must be a valid UUID.';
  if (!['suspended', 'active'].includes(status)) errors.status = 'status must be suspended or active.';
  if (status === 'suspended' && (typeof reason !== 'string' || reason.trim().length < 5 || reason.trim().length > 300)) {
    errors.reason = 'Give a reason of 5 to 300 characters.';
  }
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors } });
  }
  try {
    return res.status(200).json(await adminService.setUserStatus(req.params.id, req.user.id, status, reason?.trim()));
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    console.error(error);
    return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  }
}

module.exports = { listReports, reviewReport, listUsers, setUserStatus };