const db = require('../db');

// Seznam notifikací pro přihlášeného uživatele
exports.getOznameni = async (req, res) => {
  try {
    const result = await db.query(
      `SELECT o.id, o.hlaseni_id, o.typ, o.autor_jmeno, o.precteno, o.vytvoreno_at, h.titulek AS hlaseni_titulek
       FROM oznameni o
       JOIN hlaseni h ON o.hlaseni_id = h.id
       WHERE o.uzivatel_id = $1
       ORDER BY o.vytvoreno_at DESC`,
      [req.uzivatel.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba při načítání oznámení.' });
  }
};

// Počet nepřečtených notifikací (pro červenou tečku u zvonečku)
exports.getPocetNeprectenych = async (req, res) => {
  try {
    const result = await db.query(
      'SELECT COUNT(*) AS pocet FROM oznameni WHERE uzivatel_id = $1 AND precteno = false',
      [req.uzivatel.id]
    );
    res.json({ pocet: parseInt(result.rows[0].pocet, 10) });
  } catch (err) {
    res.status(500).json({ error: 'Chyba při zjišťování počtu nepřečtených oznámení.' });
  }
};

// Označení jedné notifikace jako přečtené
exports.oznacitJakoPrectene = async (req, res) => {
  const { id } = req.params;

  try {
    await db.query(
      'UPDATE oznameni SET precteno = true WHERE id = $1 AND uzivatel_id = $2',
      [id, req.uzivatel.id]
    );
    res.json({ message: 'Oznámení bylo označeno jako přečtené.' });
  } catch (err) {
    res.status(500).json({ error: 'Chyba při aktualizaci oznámení.' });
  }
};

// Označení všech notifikací jako přečtené
exports.oznacitVseJakoPrectene = async (req, res) => {
  try {
    await db.query(
      'UPDATE oznameni SET precteno = true WHERE uzivatel_id = $1',
      [req.uzivatel.id]
    );
    res.json({ message: 'Všechna oznámení byla označena jako přečtená.' });
  } catch (err) {
    res.status(500).json({ error: 'Chyba při aktualizaci oznámení.' });
  }
};

// Smazání oznámení
exports.smazatOznameni = async (req, res) => {
  const { id } = req.params;

  try {
    await db.query(
      'DELETE FROM oznameni WHERE id = $1 AND uzivatel_id = $2',
      [id, req.uzivatel.id]
    );
    res.json({ message: 'Oznámení bylo smazáno.' });
  } catch (err) {
    res.status(500).json({ error: 'Chyba při mazání oznámení.' });
  }
};