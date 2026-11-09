const db = require('../db');


exports.getMistnosti = async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM mistnosti ORDER BY nazev ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Chyba při načítání místností.' });
  }
};


exports.getKategorie = async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM kategorie ORDER BY nazev ASC');
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Chyba při načítání kategorií.' });
  }
};


exports.createHlaseni = async (req, res) => {
  const { mistnost_id, kategorie_id, titulek, popis } = req.body;
  const uzivatel_id = req.uzivatel.id; // Získáno z JWT tokenu přes middleware

  if (!mistnost_id || !kategorie_id || !titulek || !popis) {
    return res.status(400).json({ error: 'Všechna pole jsou povinná.' });
  }

  try {
    const noveHlaseni = await db.query(
      `INSERT INTO hlaseni (uzivatel_id, mistnost_id, kategorie_id, titulek, popis, stav)
       VALUES ($1, $2, $3, $4, $5, 'nove')
       RETURNING *`,
      [uzivatel_id, mistnost_id, kategorie_id, titulek, popis]
    );

    res.status(201).json({
      message: 'Hlášení bylo úspěšně vytvořeno.',
      hlaseni: noveHlaseni.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba při vytváření hlášení.' });
  }
};


exports.getHlaseni = async (req, res) => {
  try {
    const queryText = `
      SELECT 
        h.id, h.titulek, h.popis, h.stav, h.vytvoreno_at,
        u.jmeno AS autor_jmeno,
        m.nazev AS mistnost_nazev,
        k.nazev AS kategorie_nazev
      FROM hlaseni h
      JOIN uzivatele u ON h.uzivatel_id = u.id
      JOIN mistnosti m ON h.mistnost_id = m.id
      JOIN kategorie k ON h.kategorie_id = k.id
      ORDER BY h.vytvoreno_at DESC
    `;
    const result = await db.query(queryText);
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba při načítání hlášení.' });
  }
};

// Změna stavu hlášení + vytvoření notifikace pro autora
exports.updateStav = async (req, res) => {
  const { id } = req.params;
  const { stav } = req.body; // 'nove', 'v_reseni', 'vyreseno', 'zamitnuto'

  const povoleneStavy = ['nove', 'v_reseni', 'vyreseno', 'zamitnuto'];
  if (!povoleneStavy.includes(stav)) {
    return res.status(400).json({ error: 'Neplatný stav hlášení.' });
  }

  try {
    // 1. Zjištění původního hlášení a jeho autora
    const hlaseniRes = await db.query('SELECT uzivatel_id, titulek FROM hlaseni WHERE id = $1', [id]);
    if (hlaseniRes.rows.length === 0) {
      return res.status(404).json({ error: 'Hlášení nenalezeno.' });
    }
    const hlaseni = hlaseniRes.rows[0];

    // 2. Aktualizace stavu
    await db.query(
      'UPDATE hlaseni SET stav = $1, aktualizovano_at = CURRENT_TIMESTAMP WHERE id = $2',
      [stav, id]
    );

    // 3. Vytvoření notifikace pro autora hlášení
    const typOznameni = stav === 'vyreseno' ? 'resolved' : 'progress';
    await db.query(
      `INSERT INTO oznameni (uzivatel_id, hlaseni_id, typ, autor_jmeno)
       SELECT $1, $2, $3, $4
       WHERE EXISTS (SELECT 1 FROM uzivatele WHERE id = $1 AND upozorneni_stav = true)`,
      [hlaseni.uzivatel_id, id, typOznameni, req.uzivatel.jmeno]
    );

    res.json({ message: 'Stav hlášení byl úspěšně změněn.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba při změně stavu.' });
  }
};

// Přidání komentáře k hlášení
exports.addKomentar = async (req, res) => {
  const { id } = req.params; // ID hlášení
  const { obsah } = req.body;
  const autorId = req.uzivatel.id; // Vždy ze serveru z tokenu

  if (!obsah || obsah.trim().length === 0 || obsah.length > 500) {
    return res.status(400).json({ error: 'Komentář nesmí být prázdný a může mít max 500 znaků.' });
  }

  try {
    // 1. Vložení komentáře
    const novyKomentar = await db.query(
      `INSERT INTO komentare (hlaseni_id, uzivatel_id, obsah)
       VALUES ($1, $2, $3)
       RETURNING id, obsah, vytvoreno_at`,
      [id, autorId, obsah]
    );

    // 2. Zjištění autora hlášení
    const hlaseniRes = await db.query('SELECT uzivatel_id FROM hlaseni WHERE id = $1', [id]);
    if (hlaseniRes.rows.length > 0) {
      const autorHlaseniId = hlaseniRes.rows[0].uzivatel_id;

      // Pokud komentář píše někdo jiný než autor hlášení, vygenerujeme notifikaci
      if (autorHlaseniId !== autorId) {
        await db.query(
          `INSERT INTO oznameni (uzivatel_id, hlaseni_id, typ, autor_jmeno)
           SELECT $1, $2, 'comment', $3
           WHERE EXISTS (SELECT 1 FROM uzivatele WHERE id = $1 AND upozorneni_komentare = true)`,
          [autorHlaseniId, id, req.uzivatel.jmeno]
        );
      }
    }

    res.status(201).json({
      message: 'Komentář byl přidán.',
      komentar: novyKomentar.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba při přidávání komentáře.' });
  }
};

// Seznam komentářů pro konkrétní hlášení
exports.getKomentare = async (req, res) => {
  const { id } = req.params;

  try {
    const result = await db.query(
      `SELECT k.id, k.obsah, k.vytvoreno_at, u.jmeno AS autor_jmeno, u.role AS autor_role
       FROM komentare k
       JOIN uzivatele u ON k.uzivatel_id = u.id
       WHERE k.hlaseni_id = $1
       ORDER BY k.vytvoreno_at ASC`,
      [id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: 'Chyba při načítání komentářů.' });
  }
};