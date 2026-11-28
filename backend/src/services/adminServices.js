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

 // 3. Suspend: suspend the SELLER (reusing setUserStatus), then close the listing's reports
  if (action === 'suspend') {
    const seller = await sql`
      SELECT l.seller_id FROM reports r JOIN listings l ON l.id = r.listing_id WHERE r.id = ${reportId}`;
    const result = await setUserStatus(seller[0].seller_id, adminId, 'suspended', `Report: ${note || 'policy violation'}`);
    await sql`UPDATE reports SET status = 'actioned', action = 'suspend', admin_note = ${note || null},
              reviewed_by = ${adminId}, reviewed_at = now()
              WHERE listing_id = ${report.listing_id} AND status = 'open'`;
    return { reportId, action, ...result };
  }

  // 4. Hide or remove: check the listing's current status and update it, cancel any pending/accepted requests, and mark the report as actioned
  if (action === 'hide' && !['available', 'reserved'].includes(report.listing_status)) {
    throw httpError(409, 'INVALID_STATUS_CHANGE', `A ${report.listing_status} listing cannot be hidden.`);
  }
  if (action === 'remove' && report.listing_status === 'removed') {
    throw httpError(409, 'ALREADY_REMOVED', 'This listing is already removed.');
  }
  const newListingStatus = action === 'hide' ? 'hidden' : 'removed';

  // 5. Do all the updates in a single transaction, so that if any of them fails, none of them is applied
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

// Search by name or e-mail, filter by status
async function listUsers({ q, status }) {
  const search = q ? `%${q}%` : null;
  return sql`
    SELECT id, name, email, role, status, suspended_reason, created_at
    FROM users
    WHERE (${search}::text IS NULL OR name ILIKE ${search} OR email ILIKE ${search})
      AND (${status || null}::text IS NULL OR status = ${status || null})
    ORDER BY created_at DESC
    LIMIT 100`;
}

// Change a user's status to "suspended" or "active", and cancel/hide their listings and requests if suspended
async function setUserStatus(targetId, adminId, status, reason) {
  const rows = await sql`SELECT id, role, status FROM users WHERE id = ${targetId}`;
  const target = rows[0];
  if (!target) throw httpError(404, 'USER_NOT_FOUND', 'User not found.');
  if (target.id === adminId) throw httpError(409, 'CANNOT_CHANGE_SELF', 'You cannot change your own status.');
  if (target.role === 'admin') throw httpError(409, 'CANNOT_SUSPEND_ADMIN', 'Admins cannot be suspended.');
  if (target.status === status) throw httpError(409, 'STATUS_UNCHANGED', `This user is already ${status}.`);

  if (status === 'suspended') {
    const results = await sql.transaction([
      sql`UPDATE users SET status = 'suspended', suspended_reason = ${reason}, updated_at = now()
          WHERE id = ${targetId}`,
      sql`UPDATE requests SET status = 'cancelled', updated_at = now()
          WHERE status IN ('pending', 'accepted') AND (buyer_id = ${targetId} OR seller_id = ${targetId})
          RETURNING id`,
      sql`UPDATE listings SET status = 'hidden', hidden_reason = 'suspension', updated_at = now()
          WHERE seller_id = ${targetId} AND status IN ('available', 'reserved')
          RETURNING id`,
      sql`UPDATE listings l SET status = 'available', updated_at = now()
          WHERE l.status = 'reserved'
            AND NOT EXISTS (SELECT 1 FROM requests r WHERE r.listing_id = l.id AND r.status IN ('pending', 'accepted'))
          RETURNING id`,
    ]);
    return {
      userId: targetId, status,
      cancelledRequests: results[1].length,
      hiddenListings: results[2].length,
      releasedListings: results[3].length,
    };
  }

  // reactivate
  const results = await sql.transaction([
    sql`UPDATE users SET status = 'active', suspended_reason = NULL, updated_at = now() WHERE id = ${targetId}`,
    sql`UPDATE listings SET status = 'available', hidden_reason = NULL, updated_at = now()
        WHERE seller_id = ${targetId} AND status = 'hidden' AND hidden_reason = 'suspension'
        RETURNING id`,
  ]);
  return { userId: targetId, status, restoredListings: results[1].length };
}

module.exports = { listReports, reviewReport, listUsers, setUserStatus };