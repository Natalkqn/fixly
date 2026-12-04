const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { ApiChyba, EMAIL_REGEX, SKOLNI_DOMENA, jeSkolniEmail, jePovolenyWeb, text, fotka } = require('../utils/pomocne');
const { poslatObnovuHesla, poslatUvitani } = require('../utils/email');

const SKOLNI_EMAIL_CHYBA = 'Použijte prosím školní e-mail končící na @' + SKOLNI_DOMENA + '.';

/* Údaje o uživateli, které se posílají do aplikace (nikdy ne heslo) */
function verejnyUzivatel(u) {
  return {
    id: u.id,
    jmeno: u.jmeno,
    email: u.email,
    role: u.role,
    telefon: u.telefon || '',
    foto: u.foto || null,
    pozice: u.pozice || null,
    upozorneni_stav: u.upozorneni_stav !== false,
    upozorneni_komentare: u.upozorneni_komentare !== false
  };
}
exports.verejnyUzivatel = verejnyUzivatel;

/* JWT token s platností 24 hodin */
function vytvoritToken(u) {
  return jwt.sign(
    { id: u.id, role: u.role, email: u.email, jmeno: u.jmeno },
    process.env.JWT_SECRET,
    { expiresIn: '24h' }
  );
}

function kontrolaHesla(heslo) {
  if (typeof heslo !== 'string' || heslo.length < 8) {
    throw new ApiChyba(400, 'Heslo musí mít alespoň 8 znaků.');
  }
  if (!/[0-9]/.test(heslo)) {
    throw new ApiChyba(400, 'Heslo musí obsahovat alespoň jedno číslo.');
  }
  if (heslo.length > 200) {
    throw new ApiChyba(400, 'Heslo je příliš dlouhé.');
  }
}

// Registrace uživatele
exports.register = async (req, res) => {
  const jmeno = text(req.body.jmeno, 80, 'Jméno');
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  const { heslo } = req.body;

  if (jmeno.length < 3) throw new ApiChyba(400, 'Zadejte prosím jméno a příjmení.');
  if (!EMAIL_REGEX.test(email)) throw new ApiChyba(400, 'Zadejte platný e-mail, například novak12345@' + (SKOLNI_DOMENA || 'email.cz'));
  if (!jeSkolniEmail(email)) throw new ApiChyba(400, SKOLNI_EMAIL_CHYBA);
  kontrolaHesla(heslo);

  // Kontrola, zda e-mail už neexistuje
  const existujiciUzivatel = await db.query('SELECT id FROM uzivatele WHERE lower(email) = $1', [email]);
  if (existujiciUzivatel.rows.length > 0) {
    throw new ApiChyba(400, 'Uživatel s tímto e-mailem již existuje.');
  }

  // Zahešování hesla
  const hesloHash = await bcrypt.hash(heslo, 12);

  // Uložení do databáze
  const novyUzivatel = await db.query(
    'INSERT INTO uzivatele (jmeno, email, heslo_hash) VALUES ($1, $2, $3) RETURNING *',
    [jmeno, email, hesloHash]
  );
  const u = novyUzivatel.rows[0];

  // Uvítací e-mail – když se nepovede odeslat, registrace kvůli tomu neselže
  try {
    await poslatUvitani(u.email, u.jmeno, adresaWebu(req.body.web));
  } catch (err) {
    console.error('Uvítací e-mail se nepodařilo odeslat:', err.message);
  }

  res.status(201).json({
    message: 'Registrace proběhla úspěšně.',
    token: vytvoritToken(u),
    user: verejnyUzivatel(u)
  });
};

// Přihlášení uživatele
exports.login = async (req, res) => {
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  const { heslo } = req.body;

  if (!email || !heslo) {
    throw new ApiChyba(400, 'Zadejte e-mail a heslo.');
  }

  // Vyhledání uživatele podle e-mailu
  const vysledek = await db.query('SELECT * FROM uzivatele WHERE lower(email) = $1', [email]);
  if (vysledek.rows.length === 0) {
    throw new ApiChyba(401, 'Nesprávný e-mail nebo heslo.');
  }

  const uzivatel = vysledek.rows[0];

  // Porovnání hesla
  const spravneHeslo = await bcrypt.compare(String(heslo), uzivatel.heslo_hash);
  if (!spravneHeslo) {
    throw new ApiChyba(401, 'Nesprávný e-mail nebo heslo.');
  }

  res.json({
    message: 'Přihlášení úspěšné.',
    token: vytvoritToken(uzivatel),
    user: verejnyUzivatel(uzivatel)
  });
};

// Můj profil
exports.getMe = async (req, res) => {
  res.json(verejnyUzivatel(req.uzivatel));
};

// Úprava profilu – posílají se jen měněné údaje
exports.updateMe = async (req, res) => {
  const b = req.body;
  const zmeny = {};

  if ('jmeno' in b) {
    zmeny.jmeno = text(b.jmeno, 80, 'Jméno');
    if (zmeny.jmeno.length < 3) throw new ApiChyba(400, 'Zadejte prosím jméno a příjmení.');
  }
  if ('email' in b) {
    zmeny.email = text(b.email, 150, 'E-mail').toLowerCase();
    if (!EMAIL_REGEX.test(zmeny.email)) throw new ApiChyba(400, 'Zadejte platný e-mail, například novak12345@' + (SKOLNI_DOMENA || 'email.cz') + '.');
    // Nový e-mail musí být školní; starší účty s jiným e-mailem si ho můžou ponechat
    if (zmeny.email !== String(req.uzivatel.email).toLowerCase() && !jeSkolniEmail(zmeny.email)) {
      throw new ApiChyba(400, SKOLNI_EMAIL_CHYBA);
    }
    const jiny = await db.query('SELECT id FROM uzivatele WHERE lower(email) = $1 AND id <> $2', [zmeny.email, req.uzivatel.id]);
    if (jiny.rows.length > 0) throw new ApiChyba(400, 'Tento e-mail už používá jiný účet.');
  }
  if ('telefon' in b) {
    zmeny.telefon = text(b.telefon, 20, 'Telefon');
    if (zmeny.telefon && !/^\+?[0-9 ]{9,16}$/.test(zmeny.telefon)) {
      throw new ApiChyba(400, 'Zadejte telefon ve tvaru +420 123 456 789.');
    }
  }
  if ('foto' in b) zmeny.foto = fotka(b.foto, 300 * 1024);
  if ('upozorneni_stav' in b) zmeny.upozorneni_stav = !!b.upozorneni_stav;
  if ('upozorneni_komentare' in b) zmeny.upozorneni_komentare = !!b.upozorneni_komentare;

  const sloupce = Object.keys(zmeny);
  if (sloupce.length > 0) {
    const sety = sloupce.map((s, i) => s + ' = $' + (i + 2));
    await db.query(
      'UPDATE uzivatele SET ' + sety.join(', ') + ' WHERE id = $1',
      [req.uzivatel.id, ...sloupce.map((s) => zmeny[s])]
    );
  }

  const r = await db.query('SELECT * FROM uzivatele WHERE id = $1', [req.uzivatel.id]);
  res.json({ message: 'Profil byl uložen.', user: verejnyUzivatel(r.rows[0]) });
};

// Změna hesla
exports.changePassword = async (req, res) => {
  const { stare_heslo, nove_heslo } = req.body;
  if (!stare_heslo) throw new ApiChyba(400, 'Zadejte prosím současné heslo.');
  kontrolaHesla(nove_heslo);

  const r = await db.query('SELECT heslo_hash FROM uzivatele WHERE id = $1', [req.uzivatel.id]);
  const spravne = await bcrypt.compare(String(stare_heslo), r.rows[0].heslo_hash);
  if (!spravne) throw new ApiChyba(400, 'Současné heslo není správné.');

  const hash = await bcrypt.hash(nove_heslo, 12);
  await db.query('UPDATE uzivatele SET heslo_hash = $1 WHERE id = $2', [hash, req.uzivatel.id]);
  res.json({ message: 'Heslo bylo změněno.' });
};


/* =========================================================
   Obnova zapomenutého hesla
   1) POST /auth/zapomenute-heslo  { email, web }  → pošle e-mail s odkazem
   2) POST /auth/obnova-hesla/overit { kod }      → je odkaz ještě platný?
   3) POST /auth/obnova-hesla      { kod, heslo } → nastaví nové heslo
   ========================================================= */

const PLATNOST_ODKAZU_MIN = 60;    // jak dlouho odkaz z e-mailu platí
const ZNOVU_POSLAT_PO_S = 60;      // nejdřív za kolik sekund jde poslat další e-mail
const ODKAZ_NEPLATNY = 'Odkaz pro obnovení hesla je neplatný nebo vypršel. Požádejte prosím o nový.';

/* V databázi je jen otisk kódu, ne kód samotný */
const otiskKodu = (kod) => crypto.createHash('sha256').update(String(kod)).digest('hex');

/* Kód z odkazu: 64 znaků 0-9 a-f */
function kodZPozadavku(kod) {
  if (typeof kod !== 'string' || !/^[0-9a-f]{64}$/.test(kod)) throw new ApiChyba(400, ODKAZ_NEPLATNY);
  return kod;
}

/* Adresa webu pro odkaz v e-mailu. Web posílá svou adresu (Fixly.root), aby odkaz
   vedl tam, odkud uživatel přišel (Live Server na počítači / getfixly.site).
   Přijme se jen povolená adresa – jinak by si útočník mohl nechat poslat
   oběti odkaz na svůj web a kód by mu tam „utekl“. */
function adresaWebu(web) {
  try {
    const u = new URL(String(web));
    if ((u.protocol === 'http:' || u.protocol === 'https:') && jePovolenyWeb(u.origin)) {
      return u.origin + u.pathname.replace(/[^/]*$/, '');   // jen složka, končí lomítkem
    }
  } catch (e) { /* neplatná adresa → výchozí */ }
  return (process.env.FRONTEND_URL || 'https://getfixly.site').replace(/\/+$/, '') + '/';
}

// 1) Žádost o odkaz na obnovení hesla
exports.zapomenuteHeslo = async (req, res) => {
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  if (!EMAIL_REGEX.test(email)) throw new ApiChyba(400, 'Zadejte platný e-mail, například novak12345@' + (SKOLNI_DOMENA || 'email.cz') + '.');

  // Odpověď je vždy stejná – nikdo tak nezjistí, jestli e-mail v aplikaci má účet
  const odpoved = { message: 'Pokud k e-mailu existuje účet, poslali jsme na něj odkaz pro obnovení hesla.' };

  const r = await db.query('SELECT id, jmeno, email FROM uzivatele WHERE lower(email) = $1', [email]);
  const uzivatel = r.rows[0];
  if (!uzivatel) return res.json(odpoved);

  // Ochrana proti zahlcení schránky: nejvýš jeden e-mail za minutu
  const nedavno = await db.query(
    "SELECT 1 FROM obnova_hesla WHERE uzivatel_id = $1 AND vytvoreno_at > NOW() - make_interval(secs => $2)",
    [uzivatel.id, ZNOVU_POSLAT_PO_S]
  );
  if (nedavno.rows.length > 0) return res.json(odpoved);

  // Starší nepoužité odkazy přestanou platit, platí jen ten nejnovější
  await db.query('DELETE FROM obnova_hesla WHERE uzivatel_id = $1 AND pouzito_at IS NULL', [uzivatel.id]);

  const kod = crypto.randomBytes(32).toString('hex');
  await db.query(
    "INSERT INTO obnova_hesla (uzivatel_id, kod_hash, plati_do) VALUES ($1, $2, NOW() + make_interval(mins => $3))",
    [uzivatel.id, otiskKodu(kod), PLATNOST_ODKAZU_MIN]
  );

  const odkaz = adresaWebu(req.body.web) + 'pages/noveHeslo.html?kod=' + kod;
  try {
    await poslatObnovuHesla(uzivatel.email, uzivatel.jmeno, odkaz);
  } catch (err) {
    console.error(err);
    // Nepovedlo se odeslat → odkaz zrušíme, ať jde hned zkusit znovu
    await db.query('DELETE FROM obnova_hesla WHERE kod_hash = $1', [otiskKodu(kod)]);
    throw new ApiChyba(502, 'E-mail se nepodařilo odeslat. Zkuste to prosím za chvíli.');
  }

  res.json(odpoved);
};

// 2) Kontrola odkazu při otevření stránky „Nové heslo“
exports.overitObnovu = async (req, res) => {
  const kod = kodZPozadavku(req.body.kod);
  const r = await db.query(
    `SELECT u.email FROM obnova_hesla o JOIN uzivatele u ON u.id = o.uzivatel_id
     WHERE o.kod_hash = $1 AND o.pouzito_at IS NULL AND o.plati_do > NOW()`,
    [otiskKodu(kod)]
  );
  if (r.rows.length === 0) throw new ApiChyba(400, ODKAZ_NEPLATNY);
  res.json({ platny: true, email: r.rows[0].email });
};

// 3) Nastavení nového hesla
exports.obnovitHeslo = async (req, res) => {
  const kod = kodZPozadavku(req.body.kod);
  kontrolaHesla(req.body.heslo);
  const hash = await bcrypt.hash(req.body.heslo, 12);

  // Kód se označí jako použitý v jednom kroku – dvakrát použít nejde
  const r = await db.query(
    `UPDATE obnova_hesla SET pouzito_at = NOW()
     WHERE kod_hash = $1 AND pouzito_at IS NULL AND plati_do > NOW()
     RETURNING uzivatel_id`,
    [otiskKodu(kod)]
  );
  if (r.rows.length === 0) throw new ApiChyba(400, ODKAZ_NEPLATNY);
  const uzivatelId = r.rows[0].uzivatel_id;

  // Nové heslo + odhlášení ze všech zařízení (staré tokeny přestanou platit, viz authMiddleware)
  await db.query('UPDATE uzivatele SET heslo_hash = $1, heslo_obnoveno_at = NOW() WHERE id = $2', [hash, uzivatelId]);
  await db.query('DELETE FROM obnova_hesla WHERE uzivatel_id = $1 AND pouzito_at IS NULL', [uzivatelId]);

  res.json({ message: 'Heslo bylo změněno. Teď se můžete přihlásit.' });
};
