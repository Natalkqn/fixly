/* Vytvori / aktualizuje tabulky podle schema.sql.
   Spusteni: npm run db:migrate
   Da se spustit kdykoli znovu - data nemaze. */
const fs = require('fs');
const path = require('path');
const db = require('./index');

(async () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', '..', 'schema.sql'), 'utf8');
  await db.query(sql);
  console.log('Databáze je připravená (schema.sql proběhlo v pořádku).');
  await db.end();
})().catch(async (err) => {
  console.error('Migrace selhala:', err.message);
  await db.end();
  process.exit(1);
});
