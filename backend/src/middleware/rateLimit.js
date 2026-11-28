// Returns a middleware function that limits the number of requests from a single IP address within a given time window. If the limit is exceeded, it responds with a 429 status code and a Retry-After header.
function rateLimit({ max, windowMs }) {
  const hits = new Map(); // ip -> list of request times

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.headers['x-forwarded-for']?.split(',').pop().trim() || req.ip;

    // keep only the requests from the last windowMs (a "sliding window")
    const recent = (hits.get(ip) || []).filter((time) => now - time < windowMs);

    if (recent.length >= max) {
      const retryAfter = Math.ceil((windowMs - (now - recent[0])) / 1000);
      res.set('Retry-After', String(retryAfter));
      console.warn(`SECURITY_ALERT rate limit hit by ${ip} on ${req.originalUrl}`);
      return res.status(429).json({
        error: { code: 'TOO_MANY_REQUESTS', message: `Too many attempts. Try again in ${retryAfter} seconds.` },
      });
    }

    recent.push(now);
    hits.set(ip, recent);
    next();
  };
}

module.exports = { rateLimit };