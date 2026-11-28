// INTEGRATION (minimal Service B stand-in): read-only listings
const listingsService = require('../services/listingsServices');
const { handleError, UUID } = require('./requestsController');

// GET /api/listings?q=
async function list(req, res) {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length > 100) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: { q: 'Search must be at most 100 characters.' } } });
  }
  try {
    const listings = await listingsService.listAvailable({ q: q || null });
    return res.status(200).json(listings);
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/listings/:id
async function getOne(req, res) {
  if (!UUID.test(req.params.id)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', details: { id: 'Listing id must be a valid id.' } } });
  }
  try {
    const listing = await listingsService.getListing(req.params.id, req.user);
    return res.status(200).json(listing);
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = { list, getOne };
