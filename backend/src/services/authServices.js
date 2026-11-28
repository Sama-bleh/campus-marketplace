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

async function changePassword(userId, currentPassword, newPassword) {
  const rows = await sql`SELECT password_hash FROM users WHERE id = ${userId}`;
  const user = rows[0];

  // 1. Check if the current password is correct
  const currentOk = user ? await bcrypt.compare(currentPassword, user.password_hash) : false;
  if (!currentOk) {
    const err = new Error('Your current password is wrong.');
    err.status = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  // 2. Check if the new password is different from the current one
  if (await bcrypt.compare(newPassword, user.password_hash)) {
    const err = new Error('The new password must be different from the current one.');
    err.status = 409;
    err.code = 'SAME_PASSWORD';
    throw err;
  }

  // 3. Hash the new password and update it in the database
  const newHash = await bcrypt.hash(newPassword, 10);
  await sql`UPDATE users SET password_hash = ${newHash}, updated_at = now() WHERE id = ${userId}`;
}

module.exports = { register, login, getProfile, updateProfile, changePassword };