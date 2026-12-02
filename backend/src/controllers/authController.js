const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');

// Registrace uživatele
exports.register = async (req, res) => {
  const { jmeno, email, heslo } = req.body;

  if (!jmeno || !email || !heslo || heslo.length < 8) {
    return res.status(400).json({ error: 'Jméno, e-mail a heslo (min. 8 znaků) jsou povinné.' });
  }

  try {
    // Kontrola, zda e-mail už neexistuje
    const existujiciUzivatel = await db.query('SELECT id FROM uzivatele WHERE email = $1', [email]);
    if (existujiciUzivatel.rows.length > 0) {
      return res.status(400).json({ error: 'Uživatel s tímto e-mailem již existuje.' });
    }

    // Zahešování hesla
    const hesloHash = await bcrypt.hash(heslo, 12);

    // Uložení do databáze
    const novyUzivatel = await db.query(
      'INSERT INTO uzivatele (jmeno, email, heslo_hash) VALUES ($1, $2, $3) RETURNING id, jmeno, email, role',
      [jmeno, email, hesloHash]
    );

    res.status(201).json({
      message: 'Registrace proběhla úspěšně.',
      user: novyUzivatel.rows[0]
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba serveru při registraci.' });
  }
};

// Přihlášení uživatele
exports.login = async (req, res) => {
  const { email, heslo } = req.body;

  if (!email || !heslo) {
    return res.status(400).json({ error: 'Zadejte e-mail a heslo.' });
  }

  try {
    // Vyhledání uživatele podle e-mailu
    const vysledek = await db.query('SELECT * FROM uzivatele WHERE email = $1', [email]);
    if (vysledek.rows.length === 0) {
      return res.status(401).json({ error: 'Nesprávný e-mail nebo heslo.' });
    }

    const uzivatel = vysledek.rows[0];

    // Porovnání hesla
    const spravneHeslo = await bcrypt.compare(heslo, uzivatel.heslo_hash);
    if (!spravneHeslo) {
      return res.status(401).json({ error: 'Nesprávný e-mail nebo heslo.' });
    }

    // Vygenerování JWT tokenu s platností 24 hodin
    const token = jwt.sign(
      { id: uzivatel.id, role: uzivatel.role, email: uzivatel.email, jmeno: uzivatel.jmeno },
      process.env.JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      message: 'Přihlášení úspěšné.',
      token,
      user: {
        id: uzivatel.id,
        jmeno: uzivatel.jmeno,
        email: uzivatel.email,
        role: uzivatel.role
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Chyba serveru při přihlašování.' });
  }
};