/* Spravci, oznameni pro celou skolu a zadosti o roli spravce */
const db = require('../db');
const dotazy = require('../db/dotazy');
const { upozornit, upozornitSpravce } = require('../utils/upozorneni');
const { ApiChyba, jeSpravce, esc, ciselneId, text } = require('../utils/pomocne');


/* ---------- Spravci ---------- */

exports.getSpravci = async (req, res) => {
  res.json(await dotazy.spravci());
};

// Odebrani role spravce (z uctu se stane bezny uzivatel)
exports.odebratSpravce = async (req, res) => {
  const id = ciselneId(req.params.id, 'Správce');
  if (id === req.uzivatel.id) throw new ApiChyba(400, 'Sami sobě roli správce odebrat nemůžete.');

  const r = await db.query(
    "UPDATE uzivatele SET role = DEFAULT, pozice = NULL WHERE id = $1 AND role IN ('janitor', 'admin') RETURNING id",
    [id]
  );
  if (r.rows.length === 0) throw new ApiChyba(404, 'Správce nebyl nalezen.');
  res.json(await dotazy.spravci());
};


/* ---------- Oznameni pro celou skolu ---------- */

exports.getSkolniOznameni = async (req, res) => {
  res.json(await dotazy.skolniOznameni());
};

// Nove oznameni nahradi to stare
exports.ulozitSkolniOznameni = async (req, res) => {
  const titulek = text(req.body.titulek, 80, 'Nadpis');
  const obsah = text(req.body.text, 240, 'Text oznámení');
  if (!titulek || !obsah) throw new ApiChyba(400, 'Vyplňte nadpis i text oznámení.');

  await db.query('UPDATE oznameni_skola SET aktivni = FALSE WHERE aktivni');
  await db.query(
    'INSERT INTO oznameni_skola (titulek, text, autor_id) VALUES ($1, $2, $3)',
    [titulek, obsah, req.uzivatel.id]
  );
  res.json(await dotazy.skolniOznameni());
};

exports.smazatSkolniOznameni = async (req, res) => {
  await db.query('UPDATE oznameni_skola SET aktivni = FALSE WHERE aktivni');
  res.json(null);
};


/* ---------- Zadosti o roli spravce ---------- */

// Spravce vidi vsechny zadosti, bezny uzivatel jen sve
exports.getZadosti = async (req, res) => {
  res.json(await dotazy.zadosti(req.uzivatel, jeSpravce(req.uzivatel)));
};

exports.podatZadost = async (req, res) => {
  if (jeSpravce(req.uzivatel)) throw new ApiChyba(400, 'Roli správce už máte.');

  // Vsichni spravci maji stejnou pozici "Spravce"
  const pozice = 'Správce';
  const duvod = text(req.body.duvod, 500, 'Zdůvodnění');
  if (duvod.length < 10) throw new ApiChyba(400, 'Napište prosím pár slov, proč roli potřebujete.');

  const cekajici = await db.query(
    "SELECT id FROM zadosti_o_roli WHERE uzivatel_id = $1 AND stav = 'pending'", [req.uzivatel.id]
  );
  if (cekajici.rows.length) throw new ApiChyba(400, 'Jedna žádost už čeká na schválení.');

  await db.query(
    'INSERT INTO zadosti_o_roli (uzivatel_id, pozice, duvod) VALUES ($1, $2, $3)',
    [req.uzivatel.id, pozice, duvod]
  );
  await upozornitSpravce({
    typ: 'role', odkaz: 'uzivatelNastaveni.html#zadosti', nastaveni: null, autor: req.uzivatel.jmeno,
    text: '<strong>' + esc(req.uzivatel.jmeno) + '</strong> žádá o roli správce.'
  });

  res.status(201).json(await dotazy.zadosti(req.uzivatel, false));
};

// Uzivatel zrusi svou cekajici zadost
exports.zrusitZadost = async (req, res) => {
  await db.query("DELETE FROM zadosti_o_roli WHERE uzivatel_id = $1 AND stav = 'pending'", [req.uzivatel.id]);
  res.json(await dotazy.zadosti(req.uzivatel, false));
};

// Spravce zadost schvali ("approved") nebo zamitne ("rejected")
exports.rozhodnoutZadost = async (req, res) => {
  const id = ciselneId(req.params.id, 'Žádost');
  const { stav } = req.body;
  if (!['approved', 'rejected'].includes(stav)) throw new ApiChyba(400, 'Neplatné rozhodnutí.');

  const r = await db.query(
    "UPDATE zadosti_o_roli SET stav = $2, rozhodnuto_at = NOW() WHERE id = $1 AND stav = 'pending' RETURNING uzivatel_id",
    [id, stav]
  );
  if (r.rows.length === 0) throw new ApiChyba(404, 'Žádost nebyla nalezena nebo už je vyřízená.');
  const zadost = r.rows[0];

  if (stav === 'approved') {
    await db.query(
      "UPDATE uzivatele SET role = 'janitor', pozice = 'Správce' WHERE id = $1 AND role NOT IN ('janitor', 'admin')",
      [zadost.uzivatel_id]
    );
  }
  await upozornit(zadost.uzivatel_id, {
    typ: 'role', odkaz: 'uzivatelNastaveni.html', nastaveni: null, autor: req.uzivatel.jmeno,
    text: stav === 'approved'
      ? 'Vaše žádost o roli správce byla <strong>schválena</strong>. Teď uvidíte pohled správce.'
      : 'Vaše žádost o roli správce byla <strong>zamítnuta</strong>.'
  });

  res.json(await dotazy.zadosti(req.uzivatel, true));
};
