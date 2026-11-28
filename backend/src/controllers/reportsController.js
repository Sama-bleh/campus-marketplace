const reportsService = require('../services/reportsServices');
const { handleError, UUID } = require('./requestsController');

const REASONS = ['scam', 'prohibited', 'wrong_category', 'offensive', 'other'];

// POST /api/reports   body: { listingId, reason, note? }
async function create(req, res) {
  const body = req.body || {};
  const errors = {};
  if (!UUID.test(String(body.listingId || ''))) errors.listingId = 'listingId must be a valid id.';
  if (!REASONS.includes(body.reason)) errors.reason = `reason must be one of: ${REASONS.join(', ')}.`;
  let note = null;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== 'string' || body.note.trim().length > 500) errors.note = 'Note must be text, up to 500 characters.';
    else note = body.note.trim() || null;
  }
  // "other" means nothing unless the student explains it
  if (body.reason === 'other' && !note) errors.note = 'Please explain the reason in the note.';
  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: errors } });
  }

  try {
    const report = await reportsService.createReport({
      listingId: body.listingId, reporterId: req.user.id, reason: body.reason, note,
    });
    return res.status(201).json(report);
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = { create };
