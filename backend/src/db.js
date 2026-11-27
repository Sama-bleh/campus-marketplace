const { neon } = require('@neondatabase/serverless');
//loads neon driver 

const sql = neon(process.env.DATABASE_URL);
//connects to the database using the connection string from the .env file

module.exports = sql;
//lets other files use it with require('./db')
//will be used in register, login, and so on