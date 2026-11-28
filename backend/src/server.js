require('dotenv').config();
const express = require('express');
const cors = require('cors');
const sql = require('./db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');

const app = express();
app.use(cors());
app.use(express.json()); // lets Express read JSON bodies
app.use('/api/users', userRoutes);

//async and await tell it to wait until neon answers before continuing
app.get('/api/health/db', async (req, res) => {
  try {
    const rows = await sql`SELECT count(*) AS users FROM users`;
    res.status(200).json({ status: 'ok', users: Number(rows[0].users) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: 'error', message: 'Database not reachable' });
  }
});

const PORT = process.env.PORT || 3000;
app.use('/api/auth', authRoutes);
app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));