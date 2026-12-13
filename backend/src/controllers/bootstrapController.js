/* GET /api/bootstrap?hlaseni=ID
   Vsechno, co stranka aplikace potrebuje, jednim pozadavkem
   (misto deseti malych). S parametrem hlaseni prida i detail
   toho hlaseni - fotku, komentare, historii a poznamky. */
const db = require('../db');
const dotazy = require('../db/dotazy');
const { verejnyUzivatel } = require('./authController');
const { jeSpravce } = require('../utils/pomocne');

exports.bootstrap = async (req, res) => {
  const u = req.uzivatel;
  const spravce = jeSpravce(u);

  const [hlaseni, mistnosti, kategorie, oznameni, skolniOznameni, spravci, kontakty, zadosti] = await Promise.all([
    dotazy.seznamHlaseni(u.id),
    dotazy.mistnosti(),
    dotazy.kategorie(),
    dotazy.oznameni(u.id),
    dotazy.skolniOznameni(),
    spravce ? dotazy.spravci() : [],
    dotazy.kontakty(),
    dotazy.zadosti(u, spravce)
  ]);

  let detail = null;
  const id = Number(req.query.hlaseni);
  if (Number.isInteger(id) && id > 0 && hlaseni.some((h) => h.id === id)) {
    const s = await dotazy.jednoHlaseni(id, u.id, true);
    detail = {
      id,
      foto: s ? s.foto : null,
      fotky: s ? s.fotky : [],
      komentare: await dotazy.komentare(id, u.id),
      historie: await dotazy.historie(id),
      poznamky: spravce ? await dotazy.poznamky(id) : []
    };
  }

  res.json({
    uzivatel: verejnyUzivatel(u),
    hlaseni, mistnosti, kategorie, oznameni, skolniOznameni, spravci, kontakty, zadosti, detail
  });
};

/* GET /api/verze - zive aktualizace
   Web se sem kazdych par sekund zepta "zmenilo se neco?". Odpoved je jen kratky
   otisk (md5) poslednich zmen - novy komentar, stav hlaseni, oznameni...
   Kdyz se otisk lisi od minula, web si stahne cerstva data (/bootstrap)
   a prekresli stranku, takze ji uzivatel nemusi obnovovat. */
exports.verze = async (req, res) => {
  const r = await db.query(
    `SELECT md5(concat_ws('|',
       (SELECT max(aktualizovano_at) FROM hlaseni), (SELECT count(*) FROM hlaseni),
       (SELECT max(id) FROM komentare), (SELECT count(*) FROM komentare),
       (SELECT max(id) FROM historie), (SELECT max(id) FROM poznamky),
       (SELECT count(*) FROM mam_to_taky), (SELECT max(vytvoreno_at) FROM mam_to_taky),
       (SELECT max(id) FROM oznameni WHERE uzivatel_id = $1),
       (SELECT count(*) FROM oznameni WHERE uzivatel_id = $1),
       (SELECT count(*) FROM oznameni WHERE uzivatel_id = $1 AND NOT precteno),
       (SELECT max(id) FROM oznameni_skola), (SELECT count(*) FROM oznameni_skola WHERE aktivni),
       (SELECT max(id) FROM mistnosti), (SELECT count(*) FROM mistnosti WHERE aktivni),
       (SELECT max(id) FROM kategorie), (SELECT count(*) FROM kategorie WHERE aktivni),
       (SELECT max(id) FROM zadosti_o_roli), (SELECT max(rozhodnuto_at) FROM zadosti_o_roli),
       (SELECT count(*) FROM zadosti_o_roli),
       (SELECT role FROM uzivatele WHERE id = $1)
     )) AS verze`,
    [req.uzivatel.id]
  );
  res.set('Cache-Control', 'no-store');
  res.json({ verze: r.rows[0].verze });
};
