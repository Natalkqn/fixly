/* GET /api/bootstrap?hlaseni=ID
   Všechno, co stránka aplikace potřebuje, jedním požadavkem
   (místo deseti malých). S parametrem hlaseni přidá i detail
   toho hlášení – fotku, komentáře, historii a poznámky. */
const dotazy = require('../db/dotazy');
const { verejnyUzivatel } = require('./authController');
const { jeSpravce } = require('../utils/pomocne');

exports.bootstrap = async (req, res) => {
  const u = req.uzivatel;
  const spravce = jeSpravce(u);

  const [hlaseni, mistnosti, kategorie, oznameni, skolniOznameni, spravci, zadosti] = await Promise.all([
    dotazy.seznamHlaseni(u.id),
    dotazy.mistnosti(),
    dotazy.kategorie(),
    dotazy.oznameni(u.id),
    dotazy.skolniOznameni(),
    spravce ? dotazy.spravci() : [],
    dotazy.zadosti(u, spravce)
  ]);

  let detail = null;
  const id = Number(req.query.hlaseni);
  if (Number.isInteger(id) && id > 0 && hlaseni.some((h) => h.id === id)) {
    const s = await dotazy.jednoHlaseni(id, u.id, true);
    detail = {
      id,
      foto: s ? s.foto : null,
      komentare: await dotazy.komentare(id, u.id),
      historie: await dotazy.historie(id),
      poznamky: spravce ? await dotazy.poznamky(id) : []
    };
  }

  res.json({
    uzivatel: verejnyUzivatel(u),
    hlaseni, mistnosti, kategorie, oznameni, skolniOznameni, spravci, zadosti, detail
  });
};
