/* Udělá z existujícího účtu správce (první správce se jinak nemá jak vzniknout).
   Spuštění: npm run db:spravce -- novak12345@oavm.cz
   Účet si nejdřív vytvořte normální registrací v aplikaci. */
const db = require('./index');

const email = String(process.argv[2] || '').trim().toLowerCase();

(async () => {
  if (!email) {
    console.log('Použití: npm run db:spravce -- novak12345@oavm.cz');
    process.exitCode = 1;
    return;
  }
  const result = await db.query(
    "UPDATE uzivatele SET role = 'admin', pozice = 'Správce' WHERE lower(email) = $1 RETURNING jmeno",
    [email]
  );
  if (result.rows.length === 0) {
    console.log('Účet s e-mailem ' + email + ' neexistuje. Nejdřív se v aplikaci zaregistrujte.');
    process.exitCode = 1;
  } else {
    console.log(result.rows[0].jmeno + ' je teď správce (role admin).');
  }
})().catch((err) => {
  console.error('Chyba:', err.message);
  process.exitCode = 1;
}).finally(() => db.end());
