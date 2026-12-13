require('dotenv').config();
const { Pool } = require('pg');

const url = process.env.DATABASE_URL || '';
const pool = new Pool({
  connectionString: url,
  ssl: url.includes('sslmode=require') ? { rejectUnauthorized: false } : false,
});

module.exports = pool;