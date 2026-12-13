const crypto = require('crypto');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db');
const { ApiChyba, EMAIL_REGEX, SKOLNI_DOMENA, jeSkolniEmail, jePovolenyWeb, text, fotka } = require('../utils/pomocne');
const { poslatObnovuHesla, poslatUvitani } = require('../utils/email');

const SKOLNI_EMAIL_CHYBA = 'Použijte prosím školní e-mail končící na @' + SKOLNI_DOMENA + '.';

/* Udaje o uzivateli, ktere se posilaji do aplikace (nikdy ne heslo) */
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

/* JWT token s platnosti 24 hodin */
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

// Registrace uzivatele
exports.register = async (req, res) => {
  const jmeno = text(req.body.jmeno, 80, 'Jméno');
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  const { heslo } = req.body;

  if (jmeno.length < 3) throw new ApiChyba(400, 'Zadejte prosím jméno a příjmení.');
  if (!EMAIL_REGEX.test(email)) throw new ApiChyba(400, 'Zadejte platný e-mail, například novak12345@' + (SKOLNI_DOMENA || 'email.cz'));
  if (!jeSkolniEmail(email)) throw new ApiChyba(400, SKOLNI_EMAIL_CHYBA);
  kontrolaHesla(heslo);

  const existujiciUzivatel = await db.query('SELECT id FROM uzivatele WHERE lower(email) = $1', [email]);
  if (existujiciUzivatel.rows.length > 0) {
    throw new ApiChyba(400, 'Uživatel s tímto e-mailem již existuje.');
  }

  const hesloHash = await bcrypt.hash(heslo, 12);

  const novyUzivatel = await db.query(
    'INSERT INTO uzivatele (jmeno, email, heslo_hash) VALUES ($1, $2, $3) RETURNING *',
    [jmeno, email, hesloHash]
  );
  const u = novyUzivatel.rows[0];

  // Uvitaci e-mail - kdyz se nepovede odeslat, registrace kvuli tomu neselze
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

// Prihlaseni uzivatele
exports.login = async (req, res) => {
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  const { heslo } = req.body;

  if (!email || !heslo) {
    throw new ApiChyba(400, 'Zadejte e-mail a heslo.');
  }

  const vysledek = await db.query('SELECT * FROM uzivatele WHERE lower(email) = $1', [email]);
  if (vysledek.rows.length === 0) {
    throw new ApiChyba(401, 'Nesprávný e-mail nebo heslo.');
  }

  const uzivatel = vysledek.rows[0];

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

// Muj profil
exports.getMe = async (req, res) => {
  res.json(verejnyUzivatel(req.uzivatel));
};

// Uprava profilu - posilaji se jen menene udaje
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
    // Novy e-mail musi byt skolni; starsi ucty s jinym e-mailem si ho muzou ponechat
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

// Zmena hesla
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
   Obnova zapomenuteho hesla
   1) POST /auth/zapomenute-heslo  { email, web }  -> posle e-mail s odkazem
   2) POST /auth/obnova-hesla/overit { kod }      -> je odkaz jeste platny?
   3) POST /auth/obnova-hesla      { kod, heslo } -> nastavi nove heslo
   ========================================================= */

const PLATNOST_ODKAZU_MIN = 60;    // jak dlouho odkaz z e-mailu plati
const ZNOVU_POSLAT_PO_S = 60;      // nejdriv za kolik sekund jde poslat dalsi e-mail
const ODKAZ_NEPLATNY = 'Odkaz pro obnovení hesla je neplatný nebo vypršel. Požádejte prosím o nový.';

/* V databazi je jen otisk kodu, ne kod samotny */
const otiskKodu = (kod) => crypto.createHash('sha256').update(String(kod)).digest('hex');

/* Kod z odkazu: 64 znaku 0-9 a-f */
function kodZPozadavku(kod) {
  if (typeof kod !== 'string' || !/^[0-9a-f]{64}$/.test(kod)) throw new ApiChyba(400, ODKAZ_NEPLATNY);
  return kod;
}

/* Adresa webu pro odkaz v e-mailu. Web posila svou adresu (Fixly.root), aby odkaz
   vedl tam, odkud uzivatel prisel (Live Server na pocitaci / getfixly.site).
   Prijme se jen povolena adresa - jinak by si utocnik mohl nechat poslat
   obeti odkaz na svuj web a kod by mu tam "utekl". */
function adresaWebu(web) {
  try {
    const u = new URL(String(web));
    if ((u.protocol === 'http:' || u.protocol === 'https:') && jePovolenyWeb(u.origin)) {
      return u.origin + u.pathname.replace(/[^/]*$/, '');   // jen slozka, konci lomitkem
    }
  } catch (e) { /* neplatna adresa -> vychozi */ }
  return (process.env.FRONTEND_URL || 'https://getfixly.site').replace(/\/+$/, '') + '/';
}

// 1) Zadost o odkaz na obnoveni hesla
exports.zapomenuteHeslo = async (req, res) => {
  const email = text(req.body.email, 150, 'E-mail').toLowerCase();
  if (!EMAIL_REGEX.test(email)) throw new ApiChyba(400, 'Zadejte platný e-mail, například novak12345@' + (SKOLNI_DOMENA || 'email.cz') + '.');

  // Odpoved je vzdy stejna - nikdo tak nezjisti, jestli e-mail v aplikaci ma ucet
  const odpoved = { message: 'Pokud k e-mailu existuje účet, poslali jsme na něj odkaz pro obnovení hesla.' };

  const r = await db.query('SELECT id, jmeno, email FROM uzivatele WHERE lower(email) = $1', [email]);
  const uzivatel = r.rows[0];
  if (!uzivatel) return res.json(odpoved);

  // Ochrana proti zahlceni schranky: nejvys jeden e-mail za minutu
  const nedavno = await db.query(
    "SELECT 1 FROM obnova_hesla WHERE uzivatel_id = $1 AND vytvoreno_at > NOW() - make_interval(secs => $2)",
    [uzivatel.id, ZNOVU_POSLAT_PO_S]
  );
  if (nedavno.rows.length > 0) return res.json(odpoved);

  // Starsi nepouzite odkazy prestanou platit, plati jen ten nejnovejsi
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
    // Nepovedlo se odeslat -> odkaz zrusime, at jde hned zkusit znovu
    await db.query('DELETE FROM obnova_hesla WHERE kod_hash = $1', [otiskKodu(kod)]);
    throw new ApiChyba(502, 'E-mail se nepodařilo odeslat. Zkuste to prosím za chvíli.');
  }

  res.json(odpoved);
};

// 2) Kontrola odkazu pri otevreni stranky "Nove heslo"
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

// 3) Nastaveni noveho hesla
exports.obnovitHeslo = async (req, res) => {
  const kod = kodZPozadavku(req.body.kod);
  kontrolaHesla(req.body.heslo);
  const hash = await bcrypt.hash(req.body.heslo, 12);

  // Kod se oznaci jako pouzity v jednom kroku - dvakrat pouzit nejde
  const r = await db.query(
    `UPDATE obnova_hesla SET pouzito_at = NOW()
     WHERE kod_hash = $1 AND pouzito_at IS NULL AND plati_do > NOW()
     RETURNING uzivatel_id`,
    [otiskKodu(kod)]
  );
  if (r.rows.length === 0) throw new ApiChyba(400, ODKAZ_NEPLATNY);
  const uzivatelId = r.rows[0].uzivatel_id;

  // Nove heslo + odhlaseni ze vsech zarizeni (stare tokeny prestanou platit, viz authMiddleware)
  await db.query('UPDATE uzivatele SET heslo_hash = $1, heslo_obnoveno_at = NOW() WHERE id = $2', [hash, uzivatelId]);
  await db.query('DELETE FROM obnova_hesla WHERE uzivatel_id = $1 AND pouzito_at IS NULL', [uzivatelId]);

  res.json({ message: 'Heslo bylo změněno. Teď se můžete přihlásit.' });
};
