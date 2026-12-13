const { Pool } = require('pg');
require('dotenv').config();

if (!process.env.DATABASE_URL) {
  console.error('Chybí DATABASE_URL v souboru .env (viz .env.example).');
  process.exit(1);
}

// Databaze v pocitaci (localhost) jede bez SSL, Neon na internetu pres SSL
const mistni = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: mistni ? false : { rejectUnauthorized: false }
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  connect: () => pool.connect(),   // transakce (napr. testovaci data)
  end: () => pool.end()
};
