// INTEGRATION (minimal Service B stand-in): read-only listings so the
// Service A and Service C pages can be used end to end.
const sql = require('../db');

function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

// Database rows use snake_case, the API answers in camelCase
function toListing(row, withDescription = false) {
  return {
    id: row.id,
    title: row.title,
    price: Number(row.price), // NUMERIC arrives as text, e.g. "150.00"
    category: row.category,
    condition: row.condition,
    status: row.status,
    image: row.image || null,
    seller: { id: row.seller_id, name: row.seller_name },
    createdAt: row.created_at,
    ...(withDescription && { description: row.description }),
  };
}

// GET /api/listings?q=  available and not hidden, newest first, max 50
async function listAvailable({ q }) {
  // Escape % and _ so the search text is matched literally
  const pattern = q ? `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
  const rows = await sql`
    SELECT l.id, l.title, l.price, l.category, l.condition, l.status, l.created_at,
           l.images->0->>'url' AS image, l.seller_id, u.name AS seller_name
    FROM listings l JOIN users u ON u.id = l.seller_id
    WHERE l.status = 'available' AND l.hidden_reason IS NULL
      AND (${pattern}::text IS NULL OR l.title ILIKE ${pattern})
    ORDER BY l.created_at DESC
    LIMIT 50`;
  return rows.map((row) => toListing(row));
}

// GET /api/listings/:id  hidden or removed = 404 unless the seller or an admin asks
async function getListing(id, user) {
  const rows = await sql`
    SELECT l.id, l.title, l.description, l.price, l.category, l.condition, l.status, l.hidden_reason,
           l.created_at, l.images->0->>'url' AS image, l.seller_id, u.name AS seller_name
    FROM listings l JOIN users u ON u.id = l.seller_id
    WHERE l.id = ${id}`;
  const row = rows[0];
  const isHidden = row && (row.status === 'hidden' || row.status === 'removed' || row.hidden_reason !== null);
  const canSeeHidden = row && (row.seller_id === user.id || user.role === 'admin');
  if (!row || (isHidden && !canSeeHidden)) {
    throw httpError(404, 'LISTING_NOT_FOUND', 'This listing does not exist.');
  }
  return toListing(row, true);
}

module.exports = { listAvailable, getListing };
