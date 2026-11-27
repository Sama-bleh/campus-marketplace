const bcrypt = require('bcryptjs');
const sql = require('../db');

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

module.exports = { register };