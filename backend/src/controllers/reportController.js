const db = require('../db');
const dotazy = require('../db/dotazy');
const { upozornitSpravce, upozornitZajemce, upozornit } = require('../utils/upozorneni');
const {
  ApiChyba, STAVY, PRIORITY, jeSpravce, esc, zkratit, formatDen, lidi, ciselneId, text, fotka, fotky
} = require('../utils/pomocne');

const MAX_FOTKA = 3 * 1024 * 1024;     // jedna fotka zavady (web ji zmensi na ~200 kB)
const MAX_FOTEK = 5;                   // kolik fotek jde prilozit k jednomu hlaseni

/* Fotky z formulare: nove pole `fotky`, starsi web posila jednu `foto`.
   Vraci pole, nebo null, kdyz pozadavek fotky vubec neobsahuje (= nemenit). */
function fotkyZFormulare(body) {
  if ('fotky' in body) return fotky(body.fotky, MAX_FOTKA, MAX_FOTEK);
  if ('foto' in body) {
    const f = fotka(body.foto, MAX_FOTKA);
    return f ? [f] : [];
  }
  return null;
}
const nazevTag = (titulek) => '<strong>' + esc(titulek) + '</strong>';
const jeOtevrene = (h) => h.stav === 'nove' || h.stav === 'v_reseni';

/* Nacte hlaseni, nebo vyhodi 404 */
async function najitHlaseni(id, uzivatelId) {
  const h = await dotazy.jednoHlaseni(ciselneId(id, 'Hlášení'), uzivatelId, false);
  if (!h) throw new ApiChyba(404, 'Hlášení nenalezeno.');
  return h;
}

/* Mistnost podle ID nebo nazvu. Neznamy nazev = "Jine misto" napsane rukou. */
async function urcitMistnost(body) {
  if (body.mistnost_id) {
    const r = await db.query('SELECT id FROM mistnosti WHERE id = $1', [Number(body.mistnost_id)]);
    if (r.rows.length === 0) throw new ApiChyba(400, 'Vybraná místnost neexistuje.');
    return { mistnost_id: r.rows[0].id, mistnost_vlastni: null };
  }
  const nazev = text(body.mistnost, 50, 'Místo');
  if (!nazev) throw new ApiChyba(400, 'Vyberte prosím místnost.');
  // Nazev muze byt i s budovou a patrem: "WC muzi (VOS, 2. patro)"
  const r = await db.query(
    `SELECT id FROM mistnosti
     WHERE lower(mistnost_popisek(id)) = lower($1) OR lower(nazev) = lower($1)
     ORDER BY (lower(mistnost_popisek(id)) = lower($1)) DESC, aktivni DESC, id LIMIT 1`, [nazev]
  );
  return r.rows.length
    ? { mistnost_id: r.rows[0].id, mistnost_vlastni: null }
    : { mistnost_id: null, mistnost_vlastni: nazev };
}

/* Kategorie podle ID nebo nazvu - musi existovat.
   Vyjimka: "Ostatni" je ve formulari vzdy, takze kdyz v databazi chybi, zalozi se. */
async function urcitKategorii(body) {
  const nazev = body.kategorie_id ? '' : text(body.kategorie, 50, 'Kategorie');
  const r = body.kategorie_id
    ? await db.query('SELECT id FROM kategorie WHERE id = $1', [Number(body.kategorie_id)])
    : await db.query(
        'SELECT id FROM kategorie WHERE lower(nazev) = lower($1) ORDER BY aktivni DESC, id LIMIT 1',
        [nazev]
      );
  if (r.rows.length > 0) return r.rows[0].id;

  if (nazev.toLowerCase() === 'ostatní') {
    const nova = await db.query("INSERT INTO kategorie (nazev) VALUES ('Ostatní') RETURNING id");
    return nova.rows[0].id;
  }
  throw new ApiChyba(400, 'Vyberte prosím kategorii.');
}

/* Kontrola formulare hlaseni (nove i uprava) */
async function udajeZFormulare(body) {
  const titulek = text(body.titulek, 120, 'Název závady');
  if (titulek.length < 4) throw new ApiChyba(400, 'Popište závadu alespoň pár slovy.');
  const popis = text(body.popis, 2000, 'Popis');
  const mistnost = await urcitMistnost(body);
  const kategorie_id = await urcitKategorii(body);
  // Priorita od nahlasovatele (nepovinna, spravce ji muze zmenit)
  let priorita = null;
  if (body.priorita != null && body.priorita !== '') {
    if (!Object.prototype.hasOwnProperty.call(PRIORITY, body.priorita)) throw new ApiChyba(400, 'Neplatná priorita.');
    priorita = body.priorita;
  }
  return { titulek, popis: popis || null, kategorie_id, priorita, ...mistnost };
}


/* =========================================================
   Ciselniky - mistnosti a kategorie
   ========================================================= */

exports.getMistnosti = async (req, res) => {
  res.json(await dotazy.mistnosti());
};

exports.getKategorie = async (req, res) => {
  res.json(await dotazy.kategorie());
};

exports.addMistnost = async (req, res) => {
  const nazev = text(req.body.nazev, 50, 'Název místnosti');
  if (!nazev) throw new ApiChyba(400, 'Napište název místnosti.');
  const budova = text(req.body.budova, 40, 'Budova') || null;
  const patro = budova ? (text(req.body.patro, 30, 'Patro') || null) : null;

  // Stejny nazev smi byt v jine budove nebo na jinem patre (napr. "WC muzi")
  const stejna = await db.query(
    `SELECT id, aktivni FROM mistnosti
     WHERE lower(nazev) = lower($1) AND budova IS NOT DISTINCT FROM $2 AND patro IS NOT DISTINCT FROM $3`,
    [nazev, budova, patro]
  );
  if (stejna.rows.some((m) => m.aktivni)) throw new ApiChyba(400, 'Tato místnost už v seznamu je.');

  // Drive smazanou mistnost jen znovu zapneme
  if (stejna.rows.length) {
    await db.query('UPDATE mistnosti SET aktivni = TRUE, nazev = $2 WHERE id = $1', [stejna.rows[0].id, nazev]);
  } else {
    await db.query('INSERT INTO mistnosti (nazev, budova, patro) VALUES ($1, $2, $3)', [nazev, budova, patro]);
  }
  res.status(201).json(await dotazy.mistnosti());
};

exports.deleteMistnost = async (req, res) => {
  const id = ciselneId(req.params.id, 'Místnost');
  const pocet = await db.query('SELECT COUNT(*)::int AS n FROM mistnosti WHERE aktivni');
  if (pocet.rows[0].n <= 1) throw new ApiChyba(400, 'Musí zůstat alespoň jedna místnost.');
  await db.query('UPDATE mistnosti SET aktivni = FALSE WHERE id = $1', [id]);
  res.json(await dotazy.mistnosti());
};

exports.addKategorie = async (req, res) => {
  const nazev = text(req.body.nazev, 50, 'Název kategorie');
  const napoveda = text(req.body.napoveda, 120, 'Nápověda');
  if (!nazev) throw new ApiChyba(400, 'Napište název kategorie.');

  const stejna = await db.query('SELECT id, aktivni FROM kategorie WHERE lower(nazev) = lower($1)', [nazev]);
  if (stejna.rows.some((k) => k.aktivni)) throw new ApiChyba(400, 'Tato kategorie už v seznamu je.');

  if (stejna.rows.length) {
    await db.query('UPDATE kategorie SET aktivni = TRUE, nazev = $2, napoveda = $3 WHERE id = $1',
      [stejna.rows[0].id, nazev, napoveda || null]);
  } else {
    await db.query('INSERT INTO kategorie (nazev, napoveda) VALUES ($1, $2)', [nazev, napoveda || null]);
  }
  res.status(201).json(await dotazy.kategorie());
};

exports.deleteKategorie = async (req, res) => {
  const id = ciselneId(req.params.id, 'Kategorie');
  const pocet = await db.query('SELECT COUNT(*)::int AS n FROM kategorie WHERE aktivni');
  if (pocet.rows[0].n <= 1) throw new ApiChyba(400, 'Musí zůstat alespoň jedna kategorie.');
  await db.query('UPDATE kategorie SET aktivni = FALSE WHERE id = $1', [id]);
  res.json(await dotazy.kategorie());
};


/* =========================================================
   Hlaseni
   ========================================================= */

// Seznam vsech hlaseni (bez fotek)
exports.getHlaseni = async (req, res) => {
  res.json(await dotazy.seznamHlaseni(req.uzivatel.id));
};

// Detail hlaseni i s fotkou, komentari a historii (poznamky jen pro spravce)
exports.getDetail = async (req, res) => {
  const id = ciselneId(req.params.id, 'Hlášení');
  const hlaseni = await dotazy.jednoHlaseni(id, req.uzivatel.id, true);
  if (!hlaseni) throw new ApiChyba(404, 'Hlášení nenalezeno.');

  hlaseni.komentare = await dotazy.komentare(id, req.uzivatel.id);
  hlaseni.historie = await dotazy.historie(id);
  if (jeSpravce(req.uzivatel)) hlaseni.poznamky = await dotazy.poznamky(id);
  res.json(hlaseni);
};

// Nove hlaseni
exports.createHlaseni = async (req, res) => {
  const u = await udajeZFormulare(req.body);
  const seznamFotek = fotkyZFormulare(req.body) || [];

  // Sloupec foto = prvni fotka (podle nej se pozna "ma fotku"), fotky = vsechny
  const noveHlaseni = await db.query(
    `INSERT INTO hlaseni (uzivatel_id, mistnost_id, mistnost_vlastni, kategorie_id, titulek, popis, foto, fotky, stav, priorita)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'nove', COALESCE($9, 'stredni'))
     RETURNING id`,
    [req.uzivatel.id, u.mistnost_id, u.mistnost_vlastni, u.kategorie_id, u.titulek, u.popis,
     seznamFotek[0] || null, seznamFotek.length ? seznamFotek : null, u.priorita]
  );
  const hlaseni = await dotazy.jednoHlaseni(noveHlaseni.rows[0].id, req.uzivatel.id, false);

  await upozornitSpravce({
    typ: 'new', hlaseniId: hlaseni.id, krome: req.uzivatel.id,
    text: 'Nové hlášení ' + nazevTag(hlaseni.titulek) + ' · ' + esc(hlaseni.mistnost_nazev) +
      (hlaseni.priorita === 'vysoka' ? ' · <strong>vysoká priorita</strong>' : '')
  });

  res.status(201).json({
    message: 'Hlášení bylo úspěšně vytvořeno.',
    hlaseni
  });
};

// Nahlasovatel upravi sve hlaseni (jen dokud je "Nove")
exports.updateHlaseni = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  if (!h.je_moje) throw new ApiChyba(403, 'Upravit můžete jen své hlášení.');
  if (h.stav !== 'nove') throw new ApiChyba(400, 'Hlášení už se řeší, nejde ho upravit.');

  const u = await udajeZFormulare(req.body);
  const seznamFotek = fotkyZFormulare(req.body);
  const zmenitFoto = seznamFotek !== null;
  const prvni = zmenitFoto ? seznamFotek[0] || null : null;
  const vsechny = zmenitFoto && seznamFotek.length ? seznamFotek : null;

  await db.query(
    `UPDATE hlaseni SET titulek = $2, popis = $3, mistnost_id = $4, mistnost_vlastni = $5, kategorie_id = $6,
            foto = CASE WHEN $7 THEN $8 ELSE foto END,
            fotky = CASE WHEN $7 THEN $9::text[] ELSE fotky END,
            priorita = COALESCE($10, priorita),
            aktualizovano_at = NOW()
     WHERE id = $1`,
    [h.id, u.titulek, u.popis, u.mistnost_id, u.mistnost_vlastni, u.kategorie_id, zmenitFoto, prvni, vsechny, u.priorita]
  );
  await dotazy.zapsatHistorii(h.id, 'Nahlašovatel upravil hlášení');

  res.json({ message: 'Změny byly uloženy.', hlaseni: await dotazy.jednoHlaseni(h.id, req.uzivatel.id, false) });
};

// Nahlasovatel hlaseni stahne (jen dokud je "Nove")
exports.withdrawHlaseni = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  if (!h.je_moje) throw new ApiChyba(403, 'Zrušit můžete jen svou poruchu.');
  if (h.stav !== 'nove') throw new ApiChyba(400, 'Porucha už se řeší, nejde ji zrušit.');

  await db.query('UPDATE hlaseni SET stazeno = TRUE, aktualizovano_at = NOW() WHERE id = $1', [h.id]);
  await db.query('UPDATE oznameni SET hlaseni_id = NULL WHERE hlaseni_id = $1', [h.id]);

  await upozornitSpravce({
    typ: 'withdraw', krome: req.uzivatel.id,
    text: 'Hlášení ' + nazevTag(h.titulek) + ' (' + esc(h.mistnost_nazev) + ') nahlašovatel stáhl.'
  });
  res.json({ message: 'Hlášení bylo staženo.' });
};

/* Spravce meni stav / prioritu / prirazeni / termin.
   Zmeny se zapisou do historie a nahlasovatel (i lide s "Mam to taky") dostanou oznameni. */
exports.updateSprava = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  const b = req.body;
  const zmeny = {};
  const zaznamy = [];
  let oznameni = null;

  if (b.stav === 'reseni') b.stav = 'v_reseni';   // web pouziva zkratku "reseni"

  if (b.stav !== undefined && b.stav !== h.stav) {
    if (!['nove', 'v_reseni', 'vyreseno', 'zamitnuto'].includes(b.stav)) {
      throw new ApiChyba(400, 'Neplatný stav hlášení.');
    }
    zmeny.stav = b.stav;
    zmeny.znovu_otevreno = false;
    zmeny.slouceno_do = null;
    zaznamy.push('Stav změněn na „' + STAVY[b.stav] + '“');

    if (b.stav === 'vyreseno') {
      zmeny.vyreseno_at = new Date();
      zmeny.potvrzeno = null;
      oznameni = { typ: 'resolved', text: 'Váš požadavek ' + nazevTag(h.titulek) + ' byl vyřešen. Potvrďte prosím, že vše funguje.' };
    } else {
      zmeny.vyreseno_at = null;
      oznameni = b.stav === 'zamitnuto'
        ? { typ: 'rejected', text: 'Váš požadavek ' + nazevTag(h.titulek) + ' byl zamítnut.' }
        : { typ: 'progress', text: 'Váš požadavek ' + nazevTag(h.titulek) + ' byl označen jako <strong>' + STAVY[b.stav] + '</strong>.' };
    }
  }

  if (b.priorita !== undefined && b.priorita !== h.priorita) {
    if (!PRIORITY[b.priorita]) throw new ApiChyba(400, 'Neplatná priorita.');
    zmeny.priorita = b.priorita;
    zaznamy.push('Priorita: ' + PRIORITY[b.priorita]);
  }

  if (b.prirazeno !== undefined) {
    const kdo = text(b.prirazeno || '', 80, 'Přiřazení') || null;
    if (kdo !== (h.prirazeno || null)) {
      zmeny.prirazeno = kdo;
      zaznamy.push(kdo ? 'Přiřazeno: ' + kdo : 'Přiřazení zrušeno');
    }
  }

  if (b.planovano !== undefined) {
    const den = b.planovano || null;
    if (den && !/^\d{4}-\d{2}-\d{2}$/.test(den)) throw new ApiChyba(400, 'Neplatné datum.');
    if (den !== (h.planovano || null)) {
      zmeny.planovano = den;
      zaznamy.push(den ? 'Plánovaný termín opravy: ' + formatDen(den) : 'Plánovaný termín zrušen');
      if (den && !oznameni) {
        oznameni = { typ: 'planned', text: 'Oprava hlášení ' + nazevTag(h.titulek) + ' je naplánována na <strong>' + formatDen(den) + '</strong>' };
      } else if (den && oznameni.typ === 'progress') {
        oznameni.text += ' Plánovaná oprava: <strong>' + formatDen(den) + '</strong>';
      }
    }
  }

  const sloupce = Object.keys(zmeny);
  if (sloupce.length > 0) {
    const sety = sloupce.map((s, i) => s + ' = $' + (i + 2));
    await db.query(
      'UPDATE hlaseni SET ' + sety.join(', ') + ', aktualizovano_at = NOW() WHERE id = $1',
      [h.id, ...sloupce.map((s) => zmeny[s])]
    );
    await dotazy.zapsatHistorii(h.id, zaznamy);

    if (oznameni) {
      await upozornitZajemce(h.id, {
        ...oznameni, hlaseniId: h.id, autor: req.uzivatel.jmeno, krome: req.uzivatel.id
      });
    }
  }

  res.json({
    message: 'Hlášení bylo upraveno.',
    hlaseni: await dotazy.jednoHlaseni(h.id, req.uzivatel.id, false)
  });
};

// Puvodni endpoint pro zmenu stavu (PATCH /:id/stav) - dela totez co sprava
exports.updateStav = async (req, res) => {
  req.body = { stav: req.body.stav };
  if (!['nove', 'v_reseni', 'reseni', 'vyreseno', 'zamitnuto'].includes(req.body.stav)) {
    throw new ApiChyba(400, 'Neplatný stav hlášení.');
  }
  return exports.updateSprava(req, res);
};

// Nahlasovatel potvrdi opravu (funguje: true), nebo rekne, ze zavada trva
exports.potvrditOpravu = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  if (!h.je_moje) throw new ApiChyba(403, 'Potvrdit opravu může jen nahlašovatel.');
  if (h.stav !== 'vyreseno') throw new ApiChyba(400, 'Hlášení není označené jako vyřešené.');

  if (req.body.funguje) {
    await db.query('UPDATE hlaseni SET potvrzeno = TRUE, aktualizovano_at = NOW() WHERE id = $1', [h.id]);
    await dotazy.zapsatHistorii(h.id, 'Nahlašovatel potvrdil, že je opraveno');
    await upozornitSpravce({
      typ: 'confirm', hlaseniId: h.id, krome: req.uzivatel.id,
      text: 'Nahlašovatel potvrdil opravu: ' + nazevTag(h.titulek) + ' 👍'
    });
  } else {
    const duvod = text(req.body.text, 500, 'Popis');
    await db.query(
      `UPDATE hlaseni SET stav = 'v_reseni', potvrzeno = FALSE, znovu_otevreno = TRUE, vyreseno_at = NULL,
              aktualizovano_at = NOW() WHERE id = $1`,
      [h.id]
    );
    await dotazy.zapsatHistorii(h.id, 'Nahlašovatel uvedl, že závada trvá – hlášení znovu otevřeno');
    if (duvod) {
      await db.query('INSERT INTO komentare (hlaseni_id, uzivatel_id, obsah) VALUES ($1, $2, $3)', [h.id, req.uzivatel.id, duvod]);
    }
    await upozornitSpravce({
      typ: 'reopen', hlaseniId: h.id, krome: req.uzivatel.id,
      text: 'Závada ' + nazevTag(h.titulek) + ' podle nahlašovatele trvá – hlášení bylo znovu otevřeno.' +
            (duvod ? ' <em>„' + esc(zkratit(duvod)) + '“</em>' : '')
    });
  }

  res.json({ hlaseni: await dotazy.jednoHlaseni(h.id, req.uzivatel.id, false) });
};


/* =========================================================
   "Mam to taky" a slucovani duplicit
   ========================================================= */

exports.addMamToTaky = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  if (h.je_moje) throw new ApiChyba(400, 'Tohle je vaše vlastní hlášení.');
  if (!jeOtevrene(h)) throw new ApiChyba(400, 'Hlášení už je uzavřené.');

  const novy = await db.query(
    'INSERT INTO mam_to_taky (hlaseni_id, uzivatel_id) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING hlaseni_id',
    [h.id, req.uzivatel.id]
  );
  if (novy.rows.length) {
    await dotazy.zapsatHistorii(h.id, 'Další uživatel má stejný problém');
    await upozornitSpravce({
      typ: 'metoo', hlaseniId: h.id, krome: req.uzivatel.id,
      text: 'Stejný problém jako ' + nazevTag(h.titulek) + ' hlásí už ' + lidi(h.podporovatelu + 2) + '.'
    });
  }
  res.json({ message: 'Přidáno.' });
};

exports.removeMamToTaky = async (req, res) => {
  const id = ciselneId(req.params.id, 'Hlášení');
  await db.query('DELETE FROM mam_to_taky WHERE hlaseni_id = $1 AND uzivatel_id = $2', [id, req.uzivatel.id]);
  res.json({ message: 'Odebráno.' });
};

// Spravce slouci duplicitni hlaseni (id) do jineho (cil_id)
exports.sloucit = async (req, res) => {
  const zdroj = await najitHlaseni(req.params.id, req.uzivatel.id);
  const cil = await najitHlaseni(req.body.cil_id, req.uzivatel.id);
  if (zdroj.id === cil.id) throw new ApiChyba(400, 'Hlášení nejde sloučit samo se sebou.');
  if (zdroj.stav === 'slouceno') throw new ApiChyba(400, 'Hlášení už je sloučené.');
  if (cil.stav === 'slouceno') throw new ApiChyba(400, 'Do sloučeného hlášení nejde slučovat.');

  await db.query(
    `UPDATE hlaseni SET stav = 'slouceno', slouceno_do = $2, znovu_otevreno = FALSE, aktualizovano_at = NOW()
     WHERE id = $1`,
    [zdroj.id, cil.id]
  );

  // Autor duplicity a jeho podporovatele ted "maji to taky" u ciloveho hlaseni
  await db.query(
    `INSERT INTO mam_to_taky (hlaseni_id, uzivatel_id)
     SELECT $2, x.uzivatel_id FROM (
       SELECT uzivatel_id FROM mam_to_taky WHERE hlaseni_id = $1
       UNION SELECT $3::int
     ) x
     WHERE x.uzivatel_id <> $4
     ON CONFLICT DO NOTHING`,
    [zdroj.id, cil.id, zdroj.uzivatel_id, cil.uzivatel_id]
  );

  await dotazy.zapsatHistorii(zdroj.id, 'Sloučeno s hlášením #' + cil.id + ' (' + cil.titulek + ')');
  await dotazy.zapsatHistorii(cil.id, 'Připojeno duplicitní hlášení #' + zdroj.id + ' od ' + zdroj.autor_jmeno);

  await upozornit(zdroj.uzivatel_id, {
    typ: 'merged', hlaseniId: cil.id, autor: req.uzivatel.jmeno, krome: req.uzivatel.id,
    text: 'Vaše hlášení ' + nazevTag(zdroj.titulek) + ' bylo sloučeno s ' + nazevTag(cil.titulek) + '. Stav můžete sledovat tam.'
  });

  res.json({ message: 'Hlášení bylo sloučeno.' });
};


/* =========================================================
   Komentare a interni poznamky
   ========================================================= */

// Pridani komentare k hlaseni
exports.addKomentar = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  const obsah = text(req.body.obsah, 500, 'Komentář');
  if (!obsah) throw new ApiChyba(400, 'Komentář nesmí být prázdný.');

  const novyKomentar = await db.query(
    `INSERT INTO komentare (hlaseni_id, uzivatel_id, obsah)
     VALUES ($1, $2, $3)
     RETURNING id, obsah, vytvoreno_at`,
    [h.id, req.uzivatel.id, obsah]
  );

  const citace = ': <em>„' + esc(zkratit(obsah)) + '“</em>';
  if (jeSpravce(req.uzivatel)) {
    // Spravce odpovedel -> oznameni nahlasovateli
    await upozornit(h.uzivatel_id, {
      typ: 'comment', hlaseniId: h.id, autor: req.uzivatel.jmeno, nastaveni: 'komentare', krome: req.uzivatel.id,
      text: 'Správce přidal komentář k vašemu hlášení ' + nazevTag(h.titulek) + citace
    });
  } else {
    // Uzivatel napsal -> oznameni spravcum
    await upozornitSpravce({
      typ: 'comment', hlaseniId: h.id, autor: req.uzivatel.jmeno, nastaveni: 'komentare', krome: req.uzivatel.id,
      text: 'Nový komentář od ' + esc(req.uzivatel.jmeno) + ' u hlášení ' + nazevTag(h.titulek) + citace
    });
  }

  res.status(201).json({
    message: 'Komentář byl přidán.',
    komentar: novyKomentar.rows[0]
  });
};

// Seznam komentaru pro konkretni hlaseni
exports.getKomentare = async (req, res) => {
  const id = ciselneId(req.params.id, 'Hlášení');
  res.json(await dotazy.komentare(id, req.uzivatel.id));
};

exports.getPoznamky = async (req, res) => {
  const id = ciselneId(req.params.id, 'Hlášení');
  res.json(await dotazy.poznamky(id));
};

exports.addPoznamka = async (req, res) => {
  const h = await najitHlaseni(req.params.id, req.uzivatel.id);
  const obsah = text(req.body.obsah, 1000, 'Poznámka');
  if (!obsah) throw new ApiChyba(400, 'Poznámka nesmí být prázdná.');
  await db.query('INSERT INTO poznamky (hlaseni_id, uzivatel_id, obsah) VALUES ($1, $2, $3)', [h.id, req.uzivatel.id, obsah]);
  res.status(201).json(await dotazy.poznamky(h.id));
};
