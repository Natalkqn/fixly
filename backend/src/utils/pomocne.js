/* Drobne pomocne funkce sdilene controllery */

/* Role, ktere smi spravovat hlaseni */
const ROLE_SPRAVCU = ['janitor', 'admin'];

const STAVY = {
  nove: 'Nové',
  v_reseni: 'V řešení',
  vyreseno: 'Vyřešené',
  zamitnuto: 'Zamítnuté',
  slouceno: 'Sloučené'
};

const PRIORITY = { nizka: 'Nízká', stredni: 'Střední', vysoka: 'Vysoká' };

const jeSpravce = (uzivatel) => !!uzivatel && ROLE_SPRAVCU.includes(uzivatel.role);

/* Chyba s HTTP kodem - v app.js se z ni udela odpoved { error: zprava } */
class ApiChyba extends Error {
  constructor(status, zprava) {
    super(zprava);
    this.status = status;
  }
}

/* Ochrana proti vlozeni HTML (texty oznameni se ukazuji jako HTML) */
function esc(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

/* Zkraceni dlouheho textu do nahledu */
function zkratit(text, max = 80) {
  text = String(text || '');
  return text.length > max ? text.slice(0, max - 3) + '…' : text;
}

/* "2026-11-21" -> "pa 21. 11." (stejne jako na webu) */
function formatDen(den) {
  if (!den) return '';
  const d = new Date(den + 'T12:00:00Z');
  const dny = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
  return dny[d.getUTCDay()] + ' ' + d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '.';
}

/* 1 clovek, 3 lide, 5 lidi */
function lidi(n) {
  return n + (n === 1 ? ' člověk' : n >= 2 && n <= 4 ? ' lidé' : ' lidí');
}

/* ID z adresy (/api/reports/12) - musi byt kladne cele cislo */
function ciselneId(hodnota, coTo = 'Záznam') {
  const id = Number(hodnota);
  if (!Number.isInteger(id) || id <= 0) throw new ApiChyba(404, coTo + ' nebyl nalezen.');
  return id;
}

/* Textovy vstup: orizne mezery, hlida delku. Vraci '' kdyz chybi. */
function text(hodnota, max, nazevPole) {
  const t = typeof hodnota === 'string' ? hodnota.trim() : '';
  if (t.length > max) throw new ApiChyba(400, nazevPole + ' může mít nejvýše ' + max + ' znaků.');
  return t;
}

/* Fotka jako data URL (JPEG/PNG/WebP), maxBajtu = priblizna velikost */
function fotka(hodnota, maxBajtu) {
  if (hodnota == null || hodnota === '') return null;
  if (typeof hodnota !== 'string' || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(hodnota)) {
    throw new ApiChyba(400, 'Fotka musí být obrázek JPG, PNG nebo WebP.');
  }
  if (hodnota.length * 0.75 > maxBajtu) {
    throw new ApiChyba(400, 'Fotka je příliš velká.');
  }
  return hodnota;
}

/* Vic fotek najednou (pole data URL), nejvys maxPocet */
function fotky(hodnota, maxBajtu, maxPocet) {
  if (hodnota == null) return [];
  if (!Array.isArray(hodnota)) throw new ApiChyba(400, 'Neplatné fotky.');
  if (hodnota.length > maxPocet) throw new ApiChyba(400, 'Přiložit jde nejvýše ' + maxPocet + ' fotek.');
  return hodnota.map((f) => fotka(f, maxBajtu)).filter(Boolean);
}

const EMAIL_REGEX = /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

/* Registrovat se jde jen skolnim e-mailem. Domenu jde zmenit v .env (SKOLNI_DOMENA),
   prazdna hodnota = jakykoli e-mail. Stejna domena je i ve frontendu (js/core.js). */
const SKOLNI_DOMENA = (process.env.SKOLNI_DOMENA ?? 'oavm.cz').trim().toLowerCase();

function jeSkolniEmail(email) {
  return !SKOLNI_DOMENA || String(email).toLowerCase().endsWith('@' + SKOLNI_DOMENA);
}

/* Adresy webu, ktere smi volat API (a kam smi vest odkazy v e-mailech).
   Dalsi adresy jdou pridat v .env: CORS_ORIGINS=https://neco.cz,https://jineho.cz
   Na vlastnim pocitaci (localhost / 127.0.0.1) je povoleny jakykoli port. */
const POVOLENE_WEBY = [
  'http://localhost:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'https://getfixly.site',
  'https://www.getfixly.site',
  ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL.replace(/\/+$/, '')] : []),
  ...(process.env.CORS_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)
];
const LOCALHOST = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

function jePovolenyWeb(origin) {
  return POVOLENE_WEBY.includes(origin) || LOCALHOST.test(origin);
}

module.exports = {
  jePovolenyWeb,
  ROLE_SPRAVCU, STAVY, PRIORITY, EMAIL_REGEX, SKOLNI_DOMENA, jeSkolniEmail,
  jeSpravce, ApiChyba, esc, zkratit, formatDen, lidi, ciselneId, text, fotka, fotky
};
