const jwt = require('jsonwebtoken');
const db = require('../db');
const { jeSpravce } = require('../utils/pomocne');

/* Ověří token a načte uživatele z databáze.
   Díky tomu se změna role (schválená žádost, odebraný správce)
   projeví hned, ne až po novém přihlášení. */
exports.autentizovat = async (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Přístup odepřen: Chybí autorizační token.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ error: 'Přihlášení vypršelo. Přihlaste se prosím znovu.' });
  }

  const result = await db.query(
    `SELECT id, jmeno, email, role, telefon, foto, pozice, upozorneni_stav, upozorneni_komentare, heslo_obnoveno_at
     FROM uzivatele WHERE id = $1`,
    [payload.id]
  );
  if (result.rows.length === 0) {
    return res.status(401).json({ error: 'Účet už neexistuje. Přihlaste se prosím znovu.' });
  }

  const { heslo_obnoveno_at: obnoveno, ...uzivatel } = result.rows[0];

  /* Po obnovení zapomenutého hesla přestanou platit všechna dřívější přihlášení
     (kdyby se do účtu dostal někdo cizí, obnovou hesla ho „vyhodíte“) */
  if (obnoveno && payload.iat < Math.floor(new Date(obnoveno).getTime() / 1000)) {
    return res.status(401).json({ error: 'Heslo bylo změněno. Přihlaste se prosím znovu.' });
  }

  req.uzivatel = uzivatel;
  next();
};

exports.vyzadovatRoli = (...povoleneRole) => {
  return (req, res, next) => {
    if (!req.uzivatel || !povoleneRole.includes(req.uzivatel.role)) {
      return res.status(403).json({ error: 'Nemáte dostatečná oprávnění pro tuto akci.' });
    }
    next();
  };
};

/* Jen pro správce (školník / admin) */
exports.jenSpravce = (req, res, next) => {
  if (!jeSpravce(req.uzivatel)) {
    return res.status(403).json({ error: 'Tuto akci může udělat jen správce.' });
  }
  next();
};
