/* Drobné pomocné funkce sdílené controllery */

/* Role, které smí spravovat hlášení */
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

/* Chyba s HTTP kódem – v app.js se z ní udělá odpověď { error: zprava } */
class ApiChyba extends Error {
  constructor(status, zprava) {
    super(zprava);
    this.status = status;
  }
}

/* Ochrana proti vložení HTML (texty oznámení se ukazují jako HTML) */
function esc(text) {
  return String(text == null ? '' : text).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[c]);
}

/* Zkrácení dlouhého textu do náhledu */
function zkratit(text, max = 80) {
  text = String(text || '');
  return text.length > max ? text.slice(0, max - 3) + '…' : text;
}

/* "2026-11-21" → "pá 21. 11." (stejně jako na webu) */
function formatDen(den) {
  if (!den) return '';
  const d = new Date(den + 'T12:00:00Z');
  const dny = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
  return dny[d.getUTCDay()] + ' ' + d.getUTCDate() + '. ' + (d.getUTCMonth() + 1) + '.';
}

/* 1 člověk, 3 lidé, 5 lidí */
function lidi(n) {
  return n + (n === 1 ? ' člověk' : n >= 2 && n <= 4 ? ' lidé' : ' lidí');
}

/* ID z adresy (/api/reports/12) – musí být kladné celé číslo */
function ciselneId(hodnota, coTo = 'Záznam') {
  const id = Number(hodnota);
  if (!Number.isInteger(id) || id <= 0) throw new ApiChyba(404, coTo + ' nebyl nalezen.');
  return id;
}

/* Textový vstup: ořízne mezery, hlídá délku. Vrací '' když chybí. */
function text(hodnota, max, nazevPole) {
  const t = typeof hodnota === 'string' ? hodnota.trim() : '';
  if (t.length > max) throw new ApiChyba(400, nazevPole + ' může mít nejvýše ' + max + ' znaků.');
  return t;
}

/* Fotka jako data URL (JPEG/PNG/WebP), maxBajtu = přibližná velikost */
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

/* Víc fotek najednou (pole data URL), nejvýš maxPocet */
function fotky(hodnota, maxBajtu, maxPocet) {
  if (hodnota == null) return [];
  if (!Array.isArray(hodnota)) throw new ApiChyba(400, 'Neplatné fotky.');
  if (hodnota.length > maxPocet) throw new ApiChyba(400, 'Přiložit jde nejvýše ' + maxPocet + ' fotek.');
  return hodnota.map((f) => fotka(f, maxBajtu)).filter(Boolean);
}

const EMAIL_REGEX = /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

/* Registrovat se jde jen školním e-mailem. Doménu jde změnit v .env (SKOLNI_DOMENA),
   prázdná hodnota = jakýkoli e-mail. Stejná doména je i ve frontendu (js/core.js). */
const SKOLNI_DOMENA = (process.env.SKOLNI_DOMENA ?? 'oavm.cz').trim().toLowerCase();

function jeSkolniEmail(email) {
  return !SKOLNI_DOMENA || String(email).toLowerCase().endsWith('@' + SKOLNI_DOMENA);
}

/* Adresy webu, které smí volat API (a kam smí vést odkazy v e-mailech).
   Další adresy jdou přidat v .env: CORS_ORIGINS=https://neco.cz,https://jineho.cz
   Na vlastním počítači (localhost / 127.0.0.1) je povolený jakýkoli port. */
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
