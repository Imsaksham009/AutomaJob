/**
 * Applies db/schema.sql to the configured Postgres database.
 * Idempotent — the schema uses CREATE ... IF NOT EXISTS throughout.
 *
 *   npm run db:migrate
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import 'dotenv/config';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const pool = new Pool(
    connectionString
      ? { connectionString }
      : {
          host: process.env.PGHOST,
          port: Number(process.env.PGPORT ?? 5432),
          user: process.env.PGUSER,
          password: process.env.PGPASSWORD,
          database: process.env.PGDATABASE,
        },
  );

  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');

  try {
    console.log('Applying schema…');
    await pool.query(sql);
    console.log('✅ Schema applied.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
