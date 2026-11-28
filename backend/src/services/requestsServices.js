const sql = require('../db');
const { publishEvent } = require('../utils/events');

// Small helper: make an error the controller can turn into a status code
function httpError(status, code, message) {
  const err = new Error(message);
  err.status = status;
  err.code = code;
  return err;
}

// Database rows use snake_case, the API answers in camelCase (like the API contract)
function toRequest(row) {
  if (!row) return null;
  return {
    id: row.id,
    listingId: row.listing_id,
    buyerId: row.buyer_id,
    sellerId: row.seller_id,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.listing_title !== undefined && {
      listing: {
        id: row.listing_id,
        title: row.listing_title,
        price: Number(row.listing_price), // NUMERIC arrives as text, e.g. "150.00"
        status: row.listing_status,
        image: row.listing_image || null,
      },
      buyer: { id: row.buyer_id, name: row.buyer_name },
      seller: { id: row.seller_id, name: row.seller_name },
    }),
  };
}

function toMessage(row) {
  return {
    id: row.id,
    requestId: row.request_id,
    senderId: row.sender_id,
    senderName: row.sender_name,
    body: row.body,
    createdAt: row.created_at,
  };
}

// Works out WHY a listing could not be reserved, so we return the right status code
async function explainReserveFailure(listingId, buyerId) {
  const rows = await sql`SELECT seller_id, status FROM listings WHERE id = ${listingId}`;
  const listing = rows[0];
  if (!listing || listing.status === 'hidden' || listing.status === 'removed') {
    return httpError(404, 'LISTING_NOT_FOUND', 'This listing does not exist.');
  }
  if (listing.seller_id === buyerId) {
    return httpError(403, 'OWN_LISTING', 'You cannot request your own listing.');
  }
  return httpError(409, 'LISTING_RESERVED', 'This item is already reserved or sold.');
}

// POST /api/requests
// Reserve the listing, create the request and save the first message in ONE statement.
// One statement = all or nothing: if two buyers click at the same moment,
// only one UPDATE finds status = 'available', the other gets 0 rows -> 409.
async function createRequest({ listingId, buyerId, message }) {
  let rows;
  try {
    rows = await sql`
      WITH reserved AS (
        UPDATE listings SET status = 'reserved', updated_at = now()
        WHERE id = ${listingId} AND status = 'available' AND seller_id <> ${buyerId}
        RETURNING id, seller_id
      ),
      new_request AS (
        INSERT INTO requests (listing_id, buyer_id, seller_id)
        SELECT id, ${buyerId}::uuid, seller_id FROM reserved
        RETURNING *
      ),
      first_message AS (
        INSERT INTO messages (request_id, sender_id, body)
        SELECT id, ${buyerId}::uuid, ${message}::varchar FROM new_request
        RETURNING id
      )
      SELECT * FROM new_request`;
  } catch (error) {
    // 23505 = the unique index says this listing already has an open request
    if (error.code === '23505') throw httpError(409, 'LISTING_RESERVED', 'This item was just reserved by another buyer.');
    throw error;
  }

  if (rows.length === 0) throw await explainReserveFailure(listingId, buyerId);
  const created = toRequest(rows[0]);
  await publishEvent('RequestCreated', {
    requestId: created.id, listingId: created.listingId, buyerId: created.buyerId,
    sellerId: created.sellerId, status: created.status,
  });
  return created;
}

const DETAIL_SELECT = `
  SELECT r.*, l.title AS listing_title, l.price AS listing_price, l.status AS listing_status,
         l.images->0->>'url' AS listing_image, b.name AS buyer_name, s.name AS seller_name
  FROM requests r
  JOIN listings l ON l.id = r.listing_id
  JOIN users b ON b.id = r.buyer_id
  JOIN users s ON s.id = r.seller_id`;

// GET /api/requests?type=sent|received
// sent = requests I made as a buyer, received = requests on my listings as a seller
async function listRequests({ userId, type, status }) {
  const column = type === 'sent' ? 'r.buyer_id' : 'r.seller_id'; // picked from a fixed list, never from user text
  const params = [userId];
  let text = `${DETAIL_SELECT} WHERE ${column} = $1`;
  if (status) { params.push(status); text += ' AND r.status = $2'; }
  const rows = await sql.query(`${text} ORDER BY r.updated_at DESC LIMIT 100`, params);
  return rows.map(toRequest);
}

// Loads a request and checks the user is the buyer or the seller (else 403)
async function getRequestForUser(requestId, userId) {
  const rows = await sql.query(`${DETAIL_SELECT} WHERE r.id = $1`, [requestId]);
  const request = toRequest(rows[0]);
  if (!request) throw httpError(404, 'REQUEST_NOT_FOUND', 'This request does not exist.');
  if (request.buyerId !== userId && request.sellerId !== userId) {
    throw httpError(403, 'NOT_REQUEST_PARTICIPANT', 'This request does not belong to you.');
  }
  return request;
}

// PATCH /api/requests/:id/status   body: { "status": "accepted" | "declined" | "cancelled" }
// Status workflow:
//   pending  --accepted (seller)-->  accepted   (listing stays reserved)
//   pending  --declined (seller)-->  declined   (listing back to available)
//   pending/accepted --cancelled (buyer)--> cancelled (listing back to available)
const TRANSITIONS = {
  accepted:  { by: 'seller', from: ['pending'] },
  declined:  { by: 'seller', from: ['pending'] },
  cancelled: { by: 'buyer',  from: ['pending', 'accepted'] },
};

async function changeStatus({ requestId, userId, newStatus }) {
  const rule = TRANSITIONS[newStatus];
  const request = await getRequestForUser(requestId, userId);

  const isAllowedPerson = rule.by === 'seller' ? request.sellerId === userId : request.buyerId === userId;
  if (!isAllowedPerson) {
    throw httpError(403, 'ACTION_NOT_ALLOWED', `Only the ${rule.by} can set this request to ${newStatus}.`);
  }
  if (!rule.from.includes(request.status)) {
    throw httpError(409, 'INVALID_STATUS_CHANGE', `A ${request.status} request cannot become ${newStatus}.`);
  }

  // Update the request, and free the listing when declined/cancelled, in ONE statement.
  // "AND status = <old status>" again, in case someone changed it a moment ago.
  const freeListing = newStatus !== 'accepted';
  const rows = await sql`
    WITH changed AS (
      UPDATE requests SET status = ${newStatus}, updated_at = now()
      WHERE id = ${requestId} AND status = ${request.status}
      RETURNING *
    ),
    freed AS (
      UPDATE listings SET status = 'available', updated_at = now()
      WHERE ${freeListing}::boolean AND status = 'reserved'
        AND id IN (SELECT listing_id FROM changed)
      RETURNING id
    )
    SELECT * FROM changed`;

  if (rows.length === 0) throw httpError(409, 'REQUEST_CHANGED', 'The request changed in the meantime. Reload and try again.');
  await publishEvent('RequestStatusChanged', {
    requestId, listingId: request.listingId, from: request.status, to: newStatus,
    changedBy: userId, listingFreed: freeListing,
  });
  return getRequestForUser(requestId, userId);
}

// GET /api/requests/:id/messages  (oldest first)
async function listMessages({ requestId, userId }) {
  await getRequestForUser(requestId, userId);
  const rows = await sql`
    SELECT m.*, u.name AS sender_name
    FROM messages m JOIN users u ON u.id = m.sender_id
    WHERE m.request_id = ${requestId}
    ORDER BY m.created_at ASC
    LIMIT 500`;
  return rows.map(toMessage);
}

// POST /api/requests/:id/messages
// The thread is closed once the request is declined or cancelled (409)
async function sendMessage({ requestId, userId, body }) {
  const request = await getRequestForUser(requestId, userId);
  if (!['pending', 'accepted'].includes(request.status)) {
    throw httpError(409, 'THREAD_CLOSED', `This conversation is closed because the request is ${request.status}.`);
  }
  const rows = await sql`
    WITH inserted AS (
      INSERT INTO messages (request_id, sender_id, body)
      VALUES (${requestId}, ${userId}, ${body})
      RETURNING *
    ),
    touched AS (
      UPDATE requests SET updated_at = now() WHERE id = ${requestId} RETURNING id
    )
    SELECT inserted.*, u.name AS sender_name FROM inserted JOIN users u ON u.id = inserted.sender_id`;
  const sent = toMessage(rows[0]);
  // Only ids in the event, never the private message text
  await publishEvent('MessageSent', {
    messageId: sent.id, requestId, senderId: userId,
    recipientId: userId === request.buyerId ? request.sellerId : request.buyerId,
  });
  return sent;
}

module.exports = {
  createRequest, listRequests, getRequestForUser, changeStatus, listMessages, sendMessage,
};
