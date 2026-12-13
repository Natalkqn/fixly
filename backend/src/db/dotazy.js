/* Dotazy, ktere pouziva vic controlleru (seznam hlaseni, komentare, oznameni...) */
const db = require('./index');
const { ROLE_SPRAVCU, esc, STAVY } = require('../utils/pomocne');

/* Hlaseni i se jmenem autora, mistnosti, kategorii a "Mam to taky".
   $1 = ID prihlaseneho uzivatele (kvuli je_moje a mam_to_taky).
   Fotka se tu neposila (je velka) - jen ma_foto; cela je v detailu. */
const HLASENI_SELECT = `
  SELECT
    h.id, h.titulek, h.popis, h.stav, h.priorita, h.prirazeno,
    to_char(h.planovano, 'YYYY-MM-DD') AS planovano,
    h.vytvoreno_at, h.aktualizovano_at, h.vyreseno_at,
    h.potvrzeno, h.znovu_otevreno, h.slouceno_do, h.uzivatel_id,
    u.jmeno AS autor_jmeno,
    COALESCE(mistnost_popisek(m.id), h.mistnost_vlastni, '') AS mistnost_nazev,
    m.budova AS mistnost_budova, m.patro AS mistnost_patro,
    COALESCE(k.nazev, '') AS kategorie_nazev,
    h.mistnost_id, h.kategorie_id,
    (h.foto IS NOT NULL) AS ma_foto,
    (SELECT COUNT(*)::int FROM mam_to_taky t WHERE t.hlaseni_id = h.id) AS podporovatelu,
    EXISTS (SELECT 1 FROM mam_to_taky t WHERE t.hlaseni_id = h.id AND t.uzivatel_id = $1) AS mam_to_taky,
    (h.uzivatel_id = $1) AS je_moje
  FROM hlaseni h
  JOIN uzivatele u ON u.id = h.uzivatel_id
  LEFT JOIN mistnosti m ON m.id = h.mistnost_id
  LEFT JOIN kategorie k ON k.id = h.kategorie_id
  WHERE NOT h.stazeno`;

async function seznamHlaseni(uzivatelId) {
  const r = await db.query(HLASENI_SELECT + ' ORDER BY h.vytvoreno_at DESC', [uzivatelId]);
  return r.rows;
}

/* Jedno hlaseni (nebo null). sFotkou = prida i fotky (foto = prvni, fotky = vsechny). */
async function jednoHlaseni(id, uzivatelId, sFotkou) {
  const r = await db.query(HLASENI_SELECT + ' AND h.id = $2', [uzivatelId, id]);
  const hlaseni = r.rows[0] || null;
  if (hlaseni && sFotkou) {
    const f = await db.query('SELECT foto, fotky FROM hlaseni WHERE id = $1', [id]);
    const { foto, fotky } = f.rows[0];
    hlaseni.fotky = fotky && fotky.length ? fotky : (foto ? [foto] : []);
    hlaseni.foto = hlaseni.fotky[0] || null;
  }
  return hlaseni;
}

async function komentare(hlaseniId, uzivatelId) {
  const r = await db.query(
    `SELECT k.id, k.obsah, k.vytvoreno_at, u.jmeno AS autor_jmeno, u.role AS autor_role,
            (u.role = ANY($3::text[])) AS autor_spravce,
            (k.uzivatel_id = $2) AS je_moje
     FROM komentare k
     JOIN uzivatele u ON k.uzivatel_id = u.id
     WHERE k.hlaseni_id = $1
     ORDER BY k.vytvoreno_at ASC, k.id ASC`,
    [hlaseniId, uzivatelId, ROLE_SPRAVCU]
  );
  return r.rows;
}

async function poznamky(hlaseniId) {
  const r = await db.query(
    `SELECT p.id, p.obsah, p.vytvoreno_at, u.jmeno AS autor_jmeno
     FROM poznamky p
     JOIN uzivatele u ON p.uzivatel_id = u.id
     WHERE p.hlaseni_id = $1
     ORDER BY p.vytvoreno_at ASC, p.id ASC`,
    [hlaseniId]
  );
  return r.rows;
}

async function historie(hlaseniId) {
  const r = await db.query(
    'SELECT id, text, vytvoreno_at FROM historie WHERE hlaseni_id = $1 ORDER BY vytvoreno_at ASC, id ASC',
    [hlaseniId]
  );
  return r.rows;
}

/* Zapise jeden nebo vic radku do historie hlaseni */
async function zapsatHistorii(hlaseniId, texty) {
  for (const t of [].concat(texty)) {
    await db.query('INSERT INTO historie (hlaseni_id, text) VALUES ($1, $2)', [hlaseniId, t]);
  }
}

/* Oznameni prihlaseneho uzivatele.
   Starsi oznameni bez textu (typ + autor) dostanou text dopocitany tady. */
async function oznameni(uzivatelId) {
  const r = await db.query(
    `SELECT o.id, o.hlaseni_id, o.typ, o.autor_jmeno, o.precteno, o.vytvoreno_at, o.text, o.odkaz,
            h.titulek AS hlaseni_titulek, h.stav AS hlaseni_stav
     FROM oznameni o
     LEFT JOIN hlaseni h ON o.hlaseni_id = h.id
     WHERE o.uzivatel_id = $1
     ORDER BY o.vytvoreno_at DESC, o.id DESC`,
    [uzivatelId]
  );
  return r.rows.map((o) => {
    if (!o.text) {
      const nazev = '<strong>' + esc(o.hlaseni_titulek || 'hlášení') + '</strong>';
      o.text =
        o.typ === 'comment' ? 'Nový komentář u hlášení ' + nazev + (o.autor_jmeno ? ' od ' + esc(o.autor_jmeno) : '') + '.' :
        o.typ === 'resolved' ? 'Váš požadavek ' + nazev + ' byl vyřešen.' :
        'Váš požadavek ' + nazev + ' má nový stav: <strong>' + esc(STAVY[o.hlaseni_stav] || o.hlaseni_stav || '') + '</strong>.';
    }
    delete o.hlaseni_stav;
    return o;
  });
}

async function mistnosti() {
  const r = await db.query(
    `SELECT id, nazev, budova, patro, mistnost_popisek(id) AS popisek
     FROM mistnosti WHERE aktivni
     ORDER BY budova NULLS LAST, patro NULLS FIRST, nazev ASC`
  );
  return r.rows;
}

/* "Ostatni" vzdy na konci */
async function kategorie() {
  const r = await db.query(
    "SELECT id, nazev, napoveda FROM kategorie WHERE aktivni ORDER BY (lower(nazev) = 'ostatní'), id ASC"
  );
  return r.rows;
}

async function spravci() {
  const r = await db.query(
    'SELECT id, jmeno, email, role, pozice FROM uzivatele WHERE role = ANY($1::text[]) ORDER BY jmeno ASC',
    [ROLE_SPRAVCU]
  );
  return r.rows;
}

/* Kontakty na spravce pro vsechny prihlasene (Nastaveni -> Kontakty a pomoc).
   Telefon jen ten, ktery si spravce sam vyplnil v Nastaveni. */
async function kontakty() {
  const r = await db.query(
    'SELECT jmeno, pozice, email, telefon FROM uzivatele WHERE role = ANY($1::text[]) ORDER BY jmeno ASC',
    [ROLE_SPRAVCU]
  );
  return r.rows;
}

async function skolniOznameni() {
  const r = await db.query(
    'SELECT id, titulek, text, vytvoreno_at FROM oznameni_skola WHERE aktivni ORDER BY vytvoreno_at DESC, id DESC LIMIT 1'
  );
  return r.rows[0] || null;
}

/* Zadosti o roli: spravce vidi vsechny, ostatni jen sve */
async function zadosti(uzivatel, vsechny) {
  const r = await db.query(
    `SELECT z.id, z.pozice, z.duvod, z.stav, z.vytvoreno_at, z.rozhodnuto_at,
            u.jmeno, u.email, (z.uzivatel_id = $1) AS je_moje
     FROM zadosti_o_roli z
     JOIN uzivatele u ON u.id = z.uzivatel_id
     WHERE $2 OR z.uzivatel_id = $1
     ORDER BY z.vytvoreno_at ASC, z.id ASC`,
    [uzivatel.id, !!vsechny]
  );
  return r.rows;
}

module.exports = {
  seznamHlaseni, jednoHlaseni, komentare, poznamky, historie, zapsatHistorii,
  oznameni, mistnosti, kategorie, spravci, kontakty, skolniOznameni, zadosti
};
