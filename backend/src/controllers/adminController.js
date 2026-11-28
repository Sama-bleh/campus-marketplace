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

module.exports = { listReports, reviewReport };