const db = require('../db');
const dotazy = require('../db/dotazy');
const { ciselneId } = require('../utils/pomocne');

// Seznam notifikací pro přihlášeného uživatele
exports.getOznameni = async (req, res) => {
  res.json(await dotazy.oznameni(req.uzivatel.id));
};

// Počet nepřečtených notifikací (pro červenou tečku u zvonečku)
exports.getPocetNeprectenych = async (req, res) => {
  const result = await db.query(
    'SELECT COUNT(*) AS pocet FROM oznameni WHERE uzivatel_id = $1 AND precteno = false',
    [req.uzivatel.id]
  );
  res.json({ pocet: parseInt(result.rows[0].pocet, 10) });
};

// Označení jedné notifikace jako přečtené
exports.oznacitJakoPrectene = async (req, res) => {
  const id = ciselneId(req.params.id, 'Oznámení');
  await db.query(
    'UPDATE oznameni SET precteno = true WHERE id = $1 AND uzivatel_id = $2',
    [id, req.uzivatel.id]
  );
  res.json({ message: 'Oznámení bylo označeno jako přečtené.' });
};

// Označení všech notifikací jako přečtené
exports.oznacitVseJakoPrectene = async (req, res) => {
  await db.query(
    'UPDATE oznameni SET precteno = true WHERE uzivatel_id = $1',
    [req.uzivatel.id]
  );
  res.json({ message: 'Všechna oznámení byla označena jako přečtená.' });
};

// Smazání oznámení
exports.smazatOznameni = async (req, res) => {
  const id = ciselneId(req.params.id, 'Oznámení');
  await db.query(
    'DELETE FROM oznameni WHERE id = $1 AND uzivatel_id = $2',
    [id, req.uzivatel.id]
  );
  res.json({ message: 'Oznámení bylo smazáno.' });
};

// Smazání všech oznámení
exports.smazatVse = async (req, res) => {
  await db.query('DELETE FROM oznameni WHERE uzivatel_id = $1', [req.uzivatel.id]);
  res.json({ message: 'Všechna oznámení byla smazána.' });
};
