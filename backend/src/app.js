const express = require('express');
const cors = require('cors');
const sql = require('./db');
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const adminRoutes = require('./routes/admin');
const requestRoutes = require('./routes/requests');
const reportRoutes = require('./routes/reports');
const listingRoutes = require('./routes/listings');

const app = express();
app.use(cors());
app.use(express.json()); // lets Express read JSON bodies

// Health check WITHOUT the database: tells you where the code runs
app.get('/api/health', (req, res) => {
  const runtime = process.env.AWS_LAMBDA_FUNCTION_NAME ? 'lambda' : 'pc';
  res.status(200).json({ status: 'ok', runtime });
});

// async and await tell it to wait until Neon answers before continuing
app.get('/api/health/db', async (req, res) => {
  try {
    const rows = await sql`SELECT count(*) AS users FROM users`;
    res.status(200).json({ status: 'ok', users: Number(rows[0].users) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ status: 'error', message: 'Database not reachable' });
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/listings', listingRoutes);

module.exports = app; // let server.js (laptop) and lambda.js (AWS) use this app