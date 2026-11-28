const bcrypt = require('bcryptjs');
const sql = require('../db');
const jwt = require('jsonwebtoken');

async function register({ name, email, password }) {
  //hash the password with bcryptjs, 10 rounds of salting
  const passwordHash = await bcrypt.hash(password, 10);

  try {
    // 2. Save the new user. ${...} values are sent SEPARATELY from the SQL text,
    //    so SQL injection is impossible.
    const rows = await sql`
      INSERT INTO users (name, email, password_hash)
      VALUES (${name}, ${email}, ${passwordHash})
      RETURNING id, name, email, role, status, created_at`;
    return rows[0];
  } catch (error) {
    // 3. Postgres error 23505 = "unique value already exists" -> e-mail already used
    //   We throw a new error with a more user-friendly message and a custom code.
    if (error.code === '23505') {
      const err = new Error('An account with this e-mail already exists.');
      err.status = 409;
      err.code = 'EMAIL_TAKEN';
      throw err;
    }
    throw error; 
  }
}

async function login({ email, password }) {
  // 1. Find the user by e-mail
  const rows = await sql`SELECT * FROM users WHERE email = ${email}`;
  const user = rows[0];

  // 2. Check the password against the saved hash
  const passwordOk = user ? await bcrypt.compare(password, user.password_hash) : false;

  // 3. Same answer for "no such e-mail" and "wrong password" (don't reveal which e-mails exist)
  if (!passwordOk) {
    const err = new Error('Wrong e-mail or password.');
    err.status = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  // 4. Suspended accounts may not log in (we could also check this in the SQL query, but then we would reveal which e-mails exist)
  if (user.status === 'suspended') {
    const err = new Error('Your account is suspended.');
    err.status = 403;
    err.code = 'ACCOUNT_SUSPENDED';
    throw err;
  }

  // 5. Make the token: who they are (sub = subject) + their role, signed with the secret
  const token = jwt.sign(
    { sub: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '2h' },
  );

  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

async function getProfile(userId) {
  const rows = await sql`
    SELECT id, name, email, phone, faculty, role, status, created_at
    FROM users WHERE id = ${userId}`;
  return rows[0];
}

async function updateProfile(userId, changes) {
  const rows = await sql`
    UPDATE users SET
      name       = COALESCE(${changes.name ?? null}, name),
      phone      = COALESCE(${changes.phone ?? null}, phone),
      faculty    = COALESCE(${changes.faculty ?? null}, faculty),
      updated_at = now()
    WHERE id = ${userId}
    RETURNING id, name, email, phone, faculty, role, status`;
  return rows[0];
}

module.exports = { register, login, getProfile, updateProfile };