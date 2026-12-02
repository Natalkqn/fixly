const jwt = require('jsonwebtoken');

exports.autentizovat = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Přístup odepřen: Chybí autorizační token.' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, uzivatel) => {
    if (err) {
      return res.status(403).json({ error: 'Neplatný nebo expirovaný token.' });
    }
    req.uzivatel = uzivatel;
    next();
  });
};

exports.vyzadovatRoli = (...povoleneRole) => {
  return (req, res, next) => {
    if (!req.uzivatel || !povoleneRole.includes(req.uzivatel.role)) {
      return res.status(403).json({ error: 'Nemáte dostatečná oprávnění pro tuto akci.' });
    }
    next();
  };
};