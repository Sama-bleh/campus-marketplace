const requestsService = require('../services/requestsServices');

const STATUSES = ['accepted', 'declined', 'cancelled'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPES = ['sent', 'received'];
const REQUEST_STATUSES = ['pending', 'accepted', 'declined', 'cancelled', 'completed'];

function validationError(res, details) {
  return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details } });
}

// Turns errors from the service into the right status code
function handleError(res, error) {
  if (error.status) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message } });
  }
  // 22P02 = Postgres could not read the id (e.g. "abc" instead of a real id)
  if (error.code === '22P02') {
    return res.status(400).json({ error: { code: 'INVALID_ID', message: 'The id is not valid.' } });
  }
  console.error(error);
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
}

// Checks a message text: required, 1 to 1000 characters after trimming
function cleanText(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < 1 || text.length > 1000) return null;
  return text;
}

// POST /api/requests   body: { listingId, message }
async function create(req, res) {
  const body = req.body || {};
  const errors = {};
  if (!UUID.test(String(body.listingId || ''))) errors.listingId = 'listingId must be a valid id.';
  const message = cleanText(body.message);
  if (!message) errors.message = 'Message must be 1 to 1000 characters.';
  if (Object.keys(errors).length > 0) return validationError(res, errors);

  try {
    const request = await requestsService.createRequest({
      listingId: body.listingId, buyerId: req.user.id, message,
    });
    return res.status(201).json(request);
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/requests?type=sent|received
async function list(req, res) {
  const type = req.query.type || 'sent';
  const status = req.query.status || undefined;
  if (!TYPES.includes(type)) return validationError(res, { type: 'type must be "sent" or "received".' });
  if (status && !REQUEST_STATUSES.includes(status)) return validationError(res, { status: `status must be one of: ${REQUEST_STATUSES.join(', ')}.` });
  try {
    const requests = await requestsService.listRequests({ userId: req.user.id, type, status });
    return res.status(200).json(requests);
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/requests/:id
async function getOne(req, res) {
  try {
    if (!UUID.test(req.params.id)) return validationError(res, { id: 'Request id must be a valid id.' });
    const request = await requestsService.getRequestForUser(req.params.id, req.user.id);
    return res.status(200).json(request);
  } catch (error) {
    return handleError(res, error);
  }
}

// PATCH /api/requests/:id/status   body: { status: "accepted" | "declined" | "cancelled" }
async function changeStatus(req, res) {
  const newStatus = (req.body || {}).status;
  if (!UUID.test(req.params.id)) return validationError(res, { id: 'Request id must be a valid id.' });
  if (!STATUSES.includes(newStatus)) return validationError(res, { status: 'status must be accepted, declined or cancelled.' });
  try {
    const request = await requestsService.changeStatus({ requestId: req.params.id, userId: req.user.id, newStatus });
    return res.status(200).json(request);
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/requests/:id/messages
async function listMessages(req, res) {
  if (!UUID.test(req.params.id)) return validationError(res, { id: 'Request id must be a valid id.' });
  try {
    const messages = await requestsService.listMessages({ requestId: req.params.id, userId: req.user.id });
    return res.status(200).json(messages);
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /api/requests/:id/messages   body: { body }
async function sendMessage(req, res) {
  if (!UUID.test(req.params.id)) return validationError(res, { id: 'Request id must be a valid id.' });
  const body = cleanText((req.body || {}).body);
  if (!body) return validationError(res, { body: 'Message must be 1 to 1000 characters.' });
  try {
    const message = await requestsService.sendMessage({ requestId: req.params.id, userId: req.user.id, body });
    return res.status(201).json(message);
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = { create, list, getOne, changeStatus, listMessages, sendMessage, handleError, UUID };
