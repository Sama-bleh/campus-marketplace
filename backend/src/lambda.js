const serverless = require('serverless-http');
const app = require('./app');

// AWS calls this function for every request:
// event (from API Gateway) -> serverless-http -> your Express app -> answer back to API Gateway
exports.handler = serverless(app);