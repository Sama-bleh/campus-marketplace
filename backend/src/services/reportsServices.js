const sql = require('../db');
const { publishEvent } = require('../utils/events');

function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

function toReport(row) {
  return {
    id: row.id,
    listingId: row.listing_id,
    reporterId: row.reporter_id,
    reason: row.reason,
    note: row.note,
    status: row.status,
    createdAt: row.created_at,
  };
}

// POST /api/reports
// Saves the report with status 'open'. Service A's admin queue picks it up from there.
// Auto-moderation: if enough DIFFERENT students have open reports on a listing,
// it is hidden straight away (it stays in the admin queue for a final decision).
async function createReport({ listingId, reporterId, reason, note }) {
  // 1. The listing must exist and not be removed
  const rows = await sql`SELECT seller_id, status FROM listings WHERE id = ${listingId}`;
  const listing = rows[0];
  if (!listing || listing.status === 'removed') {
    throw httpError(404, 'LISTING_NOT_FOUND', 'This listing does not exist.');
  }

  // 2. Sellers cannot report their own listing
  if (listing.seller_id === reporterId) {
    throw httpError(403, 'OWN_LISTING', 'You cannot report your own listing.');
  }

  // 3. Save it. The unique index allows only ONE open report per user per listing (23505 -> 409)
  let saved;
  try {
    saved = await sql`
      INSERT INTO reports (listing_id, reporter_id, reason, note)
      VALUES (${listingId}, ${reporterId}, ${reason}, ${note})
      RETURNING *`;
  } catch (error) {
    if (error.code === '23505') throw httpError(409, 'ALREADY_REPORTED', 'You already reported this listing. An admin will review it.');
    throw error;
  }

  // 4. Count DIFFERENT reporters with open reports (one angry user cannot hide a listing alone)
  const counted = await sql`
    SELECT count(DISTINCT reporter_id) AS n FROM reports
    WHERE listing_id = ${listingId} AND status = 'open'`;
  const openReports = Number(counted[0].n);
  const threshold = Number(process.env.AUTO_HIDE_REPORT_THRESHOLD || 3);

  // 5. Hide the listing and cancel its active request in ONE statement
  let autoHidden = false;
  if (openReports >= threshold && ['available', 'reserved'].includes(listing.status)) {
    const hidden = await sql`
      WITH hidden AS (
        UPDATE listings SET status = 'hidden', hidden_reason = 'reports', updated_at = now()
        WHERE id = ${listingId} AND status IN ('available', 'reserved')
        RETURNING id
      ),
      cancelled AS (
        UPDATE requests SET status = 'cancelled', updated_at = now()
        WHERE listing_id IN (SELECT id FROM hidden) AND status IN ('pending', 'accepted')
        RETURNING id
      )
      SELECT id FROM hidden`;
    autoHidden = hidden.length > 0;
  }

  const report = toReport(saved[0]);
  await publishEvent('ReportCreated', {
    reportId: report.id, listingId, reporterId, reason, openReports,
  });
  if (autoHidden) {
    await publishEvent('ListingAutoHidden', {
      listingId, sellerId: listing.seller_id, openReports, threshold, previousStatus: listing.status,
    });
  }

  return { report, openReports, autoHidden };
}

module.exports = { createReport };
