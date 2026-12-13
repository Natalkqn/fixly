const db = require('../db');
const dotazy = require('../db/dotazy');
const { ciselneId } = require('../utils/pomocne');

// Seznam notifikaci pro prihlaseneho uzivatele
exports.getOznameni = async (req, res) => {
  res.json(await dotazy.oznameni(req.uzivatel.id));
};

// Pocet neprectenych notifikaci (pro cervenou tecku u zvonecku)
exports.getPocetNeprectenych = async (req, res) => {
  const result = await db.query(
    'SELECT COUNT(*) AS pocet FROM oznameni WHERE uzivatel_id = $1 AND precteno = false',
    [req.uzivatel.id]
  );
  res.json({ pocet: parseInt(result.rows[0].pocet, 10) });
};

// Oznaceni jedne notifikace jako prectene
exports.oznacitJakoPrectene = async (req, res) => {
  const id = ciselneId(req.params.id, 'Oznámení');
  await db.query(
    'UPDATE oznameni SET precteno = true WHERE id = $1 AND uzivatel_id = $2',
    [id, req.uzivatel.id]
  );
  res.json({ message: 'Oznámení bylo označeno jako přečtené.' });
};

// Oznaceni vsech notifikaci jako prectene
exports.oznacitVseJakoPrectene = async (req, res) => {
  await db.query(
    'UPDATE oznameni SET precteno = true WHERE uzivatel_id = $1',
    [req.uzivatel.id]
  );
  res.json({ message: 'Všechna oznámení byla označena jako přečtená.' });
};

// Smazani oznameni
exports.smazatOznameni = async (req, res) => {
  const id = ciselneId(req.params.id, 'Oznámení');
  await db.query(
    'DELETE FROM oznameni WHERE id = $1 AND uzivatel_id = $2',
    [id, req.uzivatel.id]
  );
  res.json({ message: 'Oznámení bylo smazáno.' });
};

// Smazani vsech oznameni
exports.smazatVse = async (req, res) => {
  await db.query('DELETE FROM oznameni WHERE uzivatel_id = $1', [req.uzivatel.id]);
  res.json({ message: 'Všechna oznámení byla smazána.' });
};
