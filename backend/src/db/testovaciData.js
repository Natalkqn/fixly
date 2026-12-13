/* Naplni databazi testovacimi daty (uzivatele, hlaseni, komentare...).
   Spusteni:  npm run db:testdata -- --ano
   - nejdriv musi probehnout  npm run db:migrate
   - bez "--ano" nic neudela (at se omylem nespusti na ostre databazi)
   - kdyz uz testovaci ucty existuji, nic neprida
   Vsechny testovaci ucty maji heslo:  Test1234  */
const bcrypt = require('bcrypt');
const db = require('./index');

const HESLO = 'Test1234';

const UZIVATELE = [
  { jmeno: 'Petr Školník (test)', email: 'test.skolnik@oavm.cz', role: 'janitor', pozice: 'Školník' },
  { jmeno: 'Jana Správcová (test)', email: 'test.spravce@oavm.cz', role: 'admin', pozice: 'Správce IT' },
  { jmeno: 'Adam Žák (test)', email: 'test.zak1@oavm.cz', role: 'user' },
  { jmeno: 'Bára Žákyně (test)', email: 'test.zak2@oavm.cz', role: 'user' },
  { jmeno: 'Karel Učitel (test)', email: 'test.ucitel@oavm.cz', role: 'user', pozice: 'Učitel' }
];

/* [autor, mistnost (budova, patro, nazev), kategorie, nazev, popis, stav, priorita, pred kolika dny] */
const HLASENI = [
  ['test.zak1', ['VOŠ', '2. patro', '204V'], 'IT a technika', 'Projektor nejde zapnout',
    'Projektor ve 204V se nezapne, kontrolka bliká oranžově.', 'v_reseni', 'vysoka', 3],
  ['test.zak2', ['VOŠ', '1. patro', 'jídelna'], 'Voda a sanita', 'Kape kohoutek u výdeje',
    'Kohoutek u výdeje jídla pořád kape.', 'nove', 'stredni', 1],
  ['test.ucitel', ['VOŠ', '3. patro', '309V'], 'Nábytek', 'Rozbitá židle u katedry',
    'Židle u katedry má prasklou nohu, nedá se na ní sedět.', 'vyreseno', 'nizka', 10],
  ['test.zak1', ['VOŠ', '2. patro', 'aula'], 'Elektro a osvětlení', 'Nesvítí dvě světla v aule',
    'V zadní části auly nesvítí dvě zářivky.', 'nove', 'stredni', 0],
  ['test.zak2', ['VOŠ', '4. patro', 'ATE'], 'IT a technika', 'Nefunguje Wi-Fi v ATE',
    'Wi-Fi v učebně ATE se neustále odpojuje.', 'v_reseni', 'vysoka', 5],
  ['test.ucitel', ['VOŠ', '3. patro', '312 WC muži'], 'Voda a sanita', 'Ucpané umyvadlo',
    'Umyvadlo vlevo je ucpané.', 'zamitnuto', 'nizka', 14],
  ['test.zak1', ['VOŠ', '2. patro', 'chodba'], 'Ostatní', 'Zaseknutá roleta na chodbě',
    'Roleta u okna naproti 207V nejde vytáhnout.', 'vyreseno', 'stredni', 20]
];

(async () => {
  if (!process.argv.includes('--ano')) {
    console.log('Testovací data se nepřidala. Spusťte:  npm run db:testdata -- --ano');
    console.log('(Pozor: nepouštějte to na ostré databázi školy.)');
    return;
  }

  const uz = await db.query("SELECT 1 FROM uzivatele WHERE email = 'test.skolnik@oavm.cz'");
  if (uz.rows.length) {
    console.log('Testovací data už v databázi jsou – nic se nepřidalo.');
    return;
  }

  const hash = await bcrypt.hash(HESLO, 12);
  const klient = await db.connect();
  try {
    await klient.query('BEGIN');

    const ids = {};
    for (const u of UZIVATELE) {
      const r = await klient.query(
        'INSERT INTO uzivatele (jmeno, email, heslo_hash, role, pozice) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [u.jmeno, u.email, hash, u.role, u.pozice || null]
      );
      ids[u.email.split('@')[0]] = r.rows[0].id;
    }
    const skolnik = 'Petr Školník (test)';

    for (const [autor, [budova, patro, mistnost], kategorie, titulek, popis, stav, priorita, dni] of HLASENI) {
      const m = await klient.query(
        'SELECT id FROM mistnosti WHERE budova = $1 AND patro = $2 AND nazev = $3 AND aktivni LIMIT 1',
        [budova, patro, mistnost]
      );
      const k = await klient.query('SELECT id FROM kategorie WHERE nazev = $1 AND aktivni LIMIT 1', [kategorie]);
      if (!m.rows.length || !k.rows.length) {
        console.log('Přeskočeno (chybí místnost nebo kategorie):', titulek);
        continue;
      }
      const vyreseno = stav === 'vyreseno';
      const h = await klient.query(
        `INSERT INTO hlaseni (uzivatel_id, mistnost_id, kategorie_id, titulek, popis, stav, priorita,
                              prirazeno, planovano, vyreseno_at, potvrzeno, vytvoreno_at, aktualizovano_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
                 CASE WHEN $10 THEN NOW() - ($11 - 2) * INTERVAL '1 day' END,
                 CASE WHEN $10 THEN TRUE END,
                 NOW() - $11 * INTERVAL '1 day', NOW())
         RETURNING id`,
        [ids[autor], m.rows[0].id, k.rows[0].id, titulek, popis, stav, priorita,
         stav === 'nove' ? null : skolnik,
         stav === 'v_reseni' ? new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10) : null,
         vyreseno, dni]
      );
      const id = h.rows[0].id;

      await klient.query(
        "INSERT INTO historie (hlaseni_id, text, vytvoreno_at) VALUES ($1, 'Hlášení vytvořeno', NOW() - $2 * INTERVAL '1 day')",
        [id, dni]
      );
      if (stav !== 'nove') {
        const zmena = { v_reseni: 'V řešení', vyreseno: 'Vyřešeno', zamitnuto: 'Zamítnuto' }[stav];
        await klient.query('INSERT INTO historie (hlaseni_id, text) VALUES ($1, $2)', [id, 'Stav změněn na ' + zmena]);
        await klient.query(
          'INSERT INTO komentare (hlaseni_id, uzivatel_id, obsah) VALUES ($1, $2, $3)',
          [id, ids['test.skolnik'], stav === 'zamitnuto'
            ? 'Umyvadlo jsme zkontrolovali, odtok funguje.'
            : 'Děkujeme, podíváme se na to.']
        );
      }
      if (stav === 'v_reseni') {
        await klient.query(
          'INSERT INTO poznamky (hlaseni_id, uzivatel_id, obsah) VALUES ($1, $2, $3)',
          [id, ids['test.spravce'], 'Interní: objednat náhradní díl.']
        );
        await klient.query(
          'INSERT INTO mam_to_taky (hlaseni_id, uzivatel_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, autor === 'test.zak1' ? ids['test.zak2'] : ids['test.zak1']]
        );
      }
    }

    await klient.query('COMMIT');
    console.log('Testovací data jsou v databázi. Účty (heslo ' + HESLO + '):');
    UZIVATELE.forEach((u) => console.log('  ' + u.email + '  (' + u.role + ')'));
  } catch (err) {
    await klient.query('ROLLBACK');
    throw err;
  } finally {
    klient.release();
  }
})()
  .then(() => db.end())
  .catch(async (err) => {
    console.error('Testovací data se nepodařilo vložit:', err.message);
    await db.end();
    process.exit(1);
  });
