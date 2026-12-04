/* Vytváření oznámení (zvoneček v aplikaci).
   Kdo má v Nastavení upozornění vypnutá, tomu se oznámení nevytvoří. */
const db = require('../db');
const { ROLE_SPRAVCU } = require('./pomocne');

/* nastaveni: 'stav' = upozornění na změny stavu / nová hlášení,
              'komentare' = upozornění na komentáře,
              null = pošle se vždy (např. žádost o roli) */
async function upozornit(prijemci, { typ, text, hlaseniId = null, odkaz = null, autor = null, nastaveni = 'stav', krome = null }) {
  const ids = [...new Set([].concat(prijemci).filter((id) => id && id !== krome))];
  if (ids.length === 0) return;

  await db.query(
    `INSERT INTO oznameni (uzivatel_id, hlaseni_id, typ, autor_jmeno, text, odkaz)
     SELECT u.id, $2, $3, $4, $5, $6
     FROM uzivatele u
     WHERE u.id = ANY($1::int[])
       AND ($7::text IS NULL
            OR ($7 = 'stav' AND u.upozorneni_stav)
            OR ($7 = 'komentare' AND u.upozorneni_komentare))`,
    [ids, hlaseniId, typ, autor, text, odkaz, nastaveni]
  );
}

/* Oznámení všem správcům (kromě toho, kdo akci udělal) */
async function upozornitSpravce(moznosti) {
  const r = await db.query('SELECT id FROM uzivatele WHERE role = ANY($1::text[])', [ROLE_SPRAVCU]);
  await upozornit(r.rows.map((x) => x.id), moznosti);
}

/* Oznámení nahlašovateli a všem, kdo klikli „Mám to taky" */
async function upozornitZajemce(hlaseniId, moznosti) {
  const r = await db.query(
    `SELECT uzivatel_id AS id FROM hlaseni WHERE id = $1
     UNION
     SELECT uzivatel_id FROM mam_to_taky WHERE hlaseni_id = $1`,
    [hlaseniId]
  );
  await upozornit(r.rows.map((x) => x.id), moznosti);
}

module.exports = { upozornit, upozornitSpravce, upozornitZajemce };
