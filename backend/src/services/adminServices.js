const sql = require('../db');

// The moderation queue: oldest report first, with the listing, the seller and who reported it
async function listReports(status) {
  return sql`
    SELECT r.id, r.reason, r.note, r.status, r.created_at,
           l.id AS listing_id, l.title AS listing_title, l.status AS listing_status,
           s.id AS seller_id, s.name AS seller_name,
           rep.name AS reporter_name
    FROM reports r
    JOIN listings l ON l.id = r.listing_id
    JOIN users s    ON s.id = l.seller_id
    JOIN users rep  ON rep.id = r.reporter_id
    WHERE r.status = ${status}
    ORDER BY r.created_at ASC`;
}

function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

async function reviewReport(reportId, adminId, action, note) {
  // 1. Check the report exists and is still open, and get the listing's current status
  const rows = await sql`
    SELECT r.status, r.listing_id, l.status AS listing_status
    FROM reports r JOIN listings l ON l.id = r.listing_id
    WHERE r.id = ${reportId}`;
  const report = rows[0];
  if (!report) throw httpError(404, 'REPORT_NOT_FOUND', 'Report not found.');
  if (report.status !== 'open') throw httpError(409, 'REPORT_ALREADY_REVIEWED', 'This report was already reviewed.');

  // 2. Dismiss: just mark the report as dismissed, with an optional note
  if (action === 'dismiss') {
    await sql`UPDATE reports SET status = 'dismissed', action = 'dismiss', admin_note = ${note || null},
              reviewed_by = ${adminId}, reviewed_at = now() WHERE id = ${reportId}`;
    return { reportId, action };
  }

  // 3. Hide or remove: check the listing's current status and update it, cancel any pending/accepted requests, and mark the report as actioned
  if (action === 'hide' && !['available', 'reserved'].includes(report.listing_status)) {
    throw httpError(409, 'INVALID_STATUS_CHANGE', `A ${report.listing_status} listing cannot be hidden.`);
  }
  if (action === 'remove' && report.listing_status === 'removed') {
    throw httpError(409, 'ALREADY_REMOVED', 'This listing is already removed.');
  }
  const newListingStatus = action === 'hide' ? 'hidden' : 'removed';

  // 4. Do all the updates in a single transaction, so that if any of them fails, none of them is applied
  await sql.transaction([
    sql`UPDATE listings SET status = ${newListingStatus}, updated_at = now() WHERE id = ${report.listing_id}`,
    sql`UPDATE requests SET status = 'cancelled', updated_at = now()
        WHERE listing_id = ${report.listing_id} AND status IN ('pending', 'accepted')`,
    sql`UPDATE reports SET status = 'actioned', action = ${action}, admin_note = ${note || null},
        reviewed_by = ${adminId}, reviewed_at = now()
        WHERE listing_id = ${report.listing_id} AND status = 'open'`,
  ]);
  return { reportId, action, listingStatus: newListingStatus };
}

module.exports = { listReports, reviewReport };