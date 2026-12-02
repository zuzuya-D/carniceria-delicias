const { Pool } = require('pg');

const connectionString = process.env.DATABASE_URL || 'postgres://postgres:postgres@db:5432/delicias_db';
// Supabase exige SSL; la base local de Docker no.
const usaSupabase = /supabase\.(co|com)/.test(connectionString);

const pool = new Pool({
  connectionString,
  ssl: usaSupabase ? { rejectUnauthorized: false } : false,
  max: process.env.VERCEL ? 1 : 10 // en Vercel cada función usa pocas conexiones
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  getClient: () => pool.connect()
};
