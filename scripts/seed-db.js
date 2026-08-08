import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pg = require(path.resolve('apps/api/node_modules/pg'));

const databaseUrl = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/creator_collab';
const pool = new pg.Pool({ connectionString: databaseUrl });

async function seed() {
  const sqlPath = path.join(process.cwd(), 'prisma', 'seed.sql');
  const sql = fs.readFileSync(sqlPath, 'utf8');
  console.log('Seeding PostgreSQL database from', sqlPath);
  await pool.query(sql);
  console.log('PostgreSQL database successfully seeded!');
  await pool.end();
}

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
