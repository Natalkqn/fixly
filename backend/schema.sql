-- =========================================================
-- Fixly - databazove schema (PostgreSQL / Neon)
--
-- Spusteni:  npm run db:migrate
--            (nebo cely soubor vlozit do SQL editoru v Neonu)
--
-- Skript jde spustit kolikrat chcete a NIC NESMAZE:
-- chybejici tabulky vytvori, chybejici sloupce doplni
-- a starsi verzi databaze prevede na aktualni.
-- =========================================================


-- ---------- Uzivatele ----------
-- role: 'janitor' (skolnik / spravce), 'admin' (administrator),
--       cokoli jineho = bezny uzivatel (vychozi 'user')
CREATE TABLE IF NOT EXISTS uzivatele (
  id            SERIAL PRIMARY KEY,
  jmeno         TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  heslo_hash    TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user'
);
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS telefon              TEXT;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS foto                 TEXT;      -- profilovka jako data URL (maly JPEG)
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS pozice               TEXT;      -- napr. "Spravce IT"
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS upozorneni_stav      BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS upozorneni_komentare BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS vytvoreno_at         TIMESTAMPTZ NOT NULL DEFAULT NOW();
-- kdy bylo heslo naposledy obnoveno pres e-mail; prihlaseni (tokeny) vydana driv prestanou platit
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS heslo_obnoveno_at    TIMESTAMPTZ;


-- ---------- Obnova zapomenuteho hesla ----------
-- Odkaz z e-mailu obsahuje nahodny kod; v databazi je ulozeny jen jeho otisk (SHA-256),
-- takze kdo by videl databazi, odkaz z ni nesestavi. Kod plati 1 hodinu a jen jednou.
CREATE TABLE IF NOT EXISTS obnova_hesla (
  id            SERIAL PRIMARY KEY,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  kod_hash      TEXT NOT NULL UNIQUE,
  plati_do      TIMESTAMPTZ NOT NULL,
  pouzito_at    TIMESTAMPTZ,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Mistnosti a kategorie (spravuje spravce) ----------
-- Mazou se jen "naoko" (aktivni = false), aby starym hlasenim zustal nazev.
CREATE TABLE IF NOT EXISTS mistnosti (
  id     SERIAL PRIMARY KEY,
  nazev  TEXT NOT NULL
);
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS aktivni BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS budova  TEXT;   -- napr. "VOS" (prazdne = zatim nezarazena)
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS patro   TEXT;   -- napr. "2. patro"
-- Stejny nazev smi byt v jine budove / na jinem patre (napr. "WC muzi")
ALTER TABLE mistnosti DROP CONSTRAINT IF EXISTS mistnosti_nazev_key;
CREATE UNIQUE INDEX IF NOT EXISTS mistnosti_misto_nazev_idx
  ON mistnosti (COALESCE(budova, ''), COALESCE(patro, ''), nazev);

CREATE TABLE IF NOT EXISTS kategorie (
  id     SERIAL PRIMARY KEY,
  nazev  TEXT NOT NULL
);
ALTER TABLE kategorie ADD COLUMN IF NOT EXISTS napoveda TEXT;               -- napr. "projektory, PC, Wi-Fi"
ALTER TABLE kategorie ADD COLUMN IF NOT EXISTS aktivni  BOOLEAN NOT NULL DEFAULT TRUE;


-- ---------- Hlaseni zavad ----------
-- stav: 'nove', 'v_reseni', 'vyreseno', 'zamitnuto', 'slouceno'
CREATE TABLE IF NOT EXISTS hlaseni (
  id                SERIAL PRIMARY KEY,
  uzivatel_id       INTEGER NOT NULL REFERENCES uzivatele(id),
  mistnost_id       INTEGER REFERENCES mistnosti(id),
  kategorie_id      INTEGER NOT NULL REFERENCES kategorie(id),
  titulek           TEXT NOT NULL,
  popis             TEXT,
  stav              TEXT NOT NULL DEFAULT 'nove',
  vytvoreno_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  aktualizovano_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
-- Misto muze byt i "Jine misto..." napsane rukou a popis je nepovinny
ALTER TABLE hlaseni ALTER COLUMN mistnost_id DROP NOT NULL;
ALTER TABLE hlaseni ALTER COLUMN popis DROP NOT NULL;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS mistnost_vlastni  TEXT;                       -- rucne napsane misto
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS priorita          TEXT NOT NULL DEFAULT 'stredni';  -- nizka / stredni / vysoka
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS prirazeno         TEXT;                       -- jmeno spravce nebo "Externi firma"
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS planovano         DATE;                       -- planovany termin opravy
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS foto              TEXT;                       -- prvni fotka zavady jako data URL (JPEG)
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS fotky             TEXT[];                     -- vsechny fotky zavady (nejvys 5)
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS vyreseno_at       TIMESTAMPTZ;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS potvrzeno         BOOLEAN;                    -- nahlasovatel potvrdil opravu
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS znovu_otevreno    BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS slouceno_do       INTEGER REFERENCES hlaseni(id);
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS stazeno           BOOLEAN NOT NULL DEFAULT FALSE;  -- nahlasovatel hlaseni stahl
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS aktualizovano_at  TIMESTAMPTZ NOT NULL DEFAULT NOW();


-- ---------- Komentare (vidi nahlasovatel i spravce) ----------
CREATE TABLE IF NOT EXISTS komentare (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  obsah         TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Interni poznamky spravcu (nahlasovatel je nevidi) ----------
CREATE TABLE IF NOT EXISTS poznamky (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  obsah         TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Historie zmen hlaseni ----------
CREATE TABLE IF NOT EXISTS historie (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  text          TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- "Mam to taky" - kdo dalsi ma stejny problem ----------
CREATE TABLE IF NOT EXISTS mam_to_taky (
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (hlaseni_id, uzivatel_id)
);


-- ---------- Oznameni v aplikaci (zvonecek) ----------
-- text = hotovy text oznameni (HTML, hodnoty jsou uz osetrene),
-- odkaz = kam oznameni vede, kdyz nepatri k hlaseni
CREATE TABLE IF NOT EXISTS oznameni (
  id            SERIAL PRIMARY KEY,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  hlaseni_id    INTEGER REFERENCES hlaseni(id) ON DELETE CASCADE,
  typ           TEXT NOT NULL,
  autor_jmeno   TEXT,
  precteno      BOOLEAN NOT NULL DEFAULT FALSE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE oznameni ALTER COLUMN hlaseni_id DROP NOT NULL;   -- napr. zadost o roli k hlaseni nepatri
ALTER TABLE oznameni ALTER COLUMN autor_jmeno DROP NOT NULL;  -- napr. "nove hlaseni" nema autora akce
ALTER TABLE oznameni ADD COLUMN IF NOT EXISTS text  TEXT;
ALTER TABLE oznameni ADD COLUMN IF NOT EXISTS odkaz TEXT;


-- ---------- Oznameni pro celou skolu (banner na hlavni strance) ----------
CREATE TABLE IF NOT EXISTS oznameni_skola (
  id            SERIAL PRIMARY KEY,
  titulek       TEXT NOT NULL,
  text          TEXT NOT NULL,
  autor_id      INTEGER REFERENCES uzivatele(id) ON DELETE SET NULL,
  aktivni       BOOLEAN NOT NULL DEFAULT TRUE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Zadosti o roli spravce ----------
-- stav: 'pending' (ceka), 'approved' (schvaleno), 'rejected' (zamitnuto)
CREATE TABLE IF NOT EXISTS zadosti_o_roli (
  id             SERIAL PRIMARY KEY,
  uzivatel_id    INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  pozice         TEXT NOT NULL,
  duvod          TEXT NOT NULL,
  stav           TEXT NOT NULL DEFAULT 'pending' CHECK (stav IN ('pending', 'approved', 'rejected')),
  vytvoreno_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  rozhodnuto_at  TIMESTAMPTZ
);


-- =========================================================
-- Prevod starsi verze databaze
-- =========================================================
DO $$
DECLARE
  r        RECORD;
  vychozi  TEXT;
BEGIN
  -- 1) Stare kontroly (CHECK) hodnot role / stavu / priority zrusime,
  --    pribyly nove hodnoty (napr. stav 'slouceno'). Nove kontroly se pridaji nize.
  FOR r IN
    SELECT c.conrelid::regclass AS tabulka, c.conname
    FROM pg_constraint c
    WHERE c.contype = 'c'
      AND c.conrelid IN ('uzivatele'::regclass, 'hlaseni'::regclass)
      AND pg_get_constraintdef(c.oid) ~* '(role|stav|priorita)'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tabulka, r.conname);
  END LOOP;

  -- 2) Sloupce role a stav prevedeme na obycejny text (kdyby byly enum / varchar)
  FOR r IN
    SELECT table_name::text AS tabulka, column_name::text AS sloupec, column_default
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND (table_name::text, column_name::text) IN (('uzivatele', 'role'), ('hlaseni', 'stav'))
      AND data_type <> 'text'
  LOOP
    vychozi := substring(r.column_default from '''([^'']*)''');
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP DEFAULT', r.tabulka, r.sloupec);
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE TEXT USING %I::text', r.tabulka, r.sloupec, r.sloupec);
    IF vychozi IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ALTER COLUMN %I SET DEFAULT %L', r.tabulka, r.sloupec, vychozi);
    END IF;
  END LOOP;

  -- Novy ucet musi mit nejakou vychozi roli
  IF (SELECT column_default FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'uzivatele' AND column_name = 'role') IS NULL THEN
    ALTER TABLE uzivatele ALTER COLUMN role SET DEFAULT 'user';
  END IF;

  -- 3) Casy bez casoveho pasma prevedeme na TIMESTAMPTZ
  --    (jinak by se na pocitaci v CR zobrazovaly o hodinu ci dve posunute)
  FOR r IN
    SELECT table_name::text AS tabulka, column_name::text AS sloupec
    FROM information_schema.columns
    WHERE table_schema = current_schema()
      AND table_name::text IN ('uzivatele', 'mistnosti', 'kategorie', 'hlaseni', 'komentare', 'oznameni')
      AND data_type = 'timestamp without time zone'
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I TYPE TIMESTAMPTZ USING %I AT TIME ZONE ''UTC''',
                   r.tabulka, r.sloupec, r.sloupec);
  END LOOP;

  -- 4) Kontroly povolenych hodnot
  ALTER TABLE hlaseni ADD CONSTRAINT hlaseni_stav_check
    CHECK (stav IN ('nove', 'v_reseni', 'vyreseno', 'zamitnuto', 'slouceno'));
  ALTER TABLE hlaseni ADD CONSTRAINT hlaseni_priorita_check
    CHECK (priorita IN ('nizka', 'stredni', 'vysoka'));
END $$;


-- Starsi hlaseni s jednou fotkou -> pole fotek
UPDATE hlaseni SET fotky = ARRAY[foto] WHERE foto IS NOT NULL AND fotky IS NULL;


-- =========================================================
-- Indexy (rychlejsi hledani)
-- =========================================================
CREATE INDEX IF NOT EXISTS hlaseni_uzivatel_idx   ON hlaseni (uzivatel_id);
CREATE INDEX IF NOT EXISTS komentare_hlaseni_idx  ON komentare (hlaseni_id);
CREATE INDEX IF NOT EXISTS poznamky_hlaseni_idx   ON poznamky (hlaseni_id);
CREATE INDEX IF NOT EXISTS historie_hlaseni_idx   ON historie (hlaseni_id);
CREATE INDEX IF NOT EXISTS oznameni_uzivatel_idx  ON oznameni (uzivatel_id);
CREATE INDEX IF NOT EXISTS zadosti_uzivatel_idx   ON zadosti_o_roli (uzivatel_id);
CREATE INDEX IF NOT EXISTS obnova_uzivatel_idx    ON obnova_hesla (uzivatel_id);


-- =========================================================
-- Vychozi mistnosti a kategorie (jen do prazdne databaze)
-- =========================================================
-- Mistnosti vklada blok niz (skola -> budova -> patro).

-- Prejmenovani budov OA (jen jednou, u starsi databaze):
-- Hlavni budova -> Vez, Pavilon -> Hlavni budova, 1. patro -> prizemi
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM mistnosti WHERE budova = 'Pavilon') THEN
    UPDATE mistnosti SET budova = '__vez__' WHERE budova = 'Hlavní budova';
    UPDATE mistnosti SET budova = 'Hlavní budova' WHERE budova = 'Pavilon';
    UPDATE mistnosti SET budova = 'Věž' WHERE budova = '__vez__';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM mistnosti WHERE patro = 'přízemí') THEN
    UPDATE mistnosti SET patro = 'přízemí' WHERE patro = '1. patro';
  END IF;
END $$;

-- =========================================================
-- Rozdeleni mistnosti: budova -> patro -> mistnost
-- VOS a OA - Skolka, Vez, Hlavni budova (podle obchuzky skoly). Stejne pojmenovana nezarazena mistnost (napr. "204V")
-- se jen zaradi, takze stara hlaseni zustanou u ni.
-- Smazanou mistnost (aktivni = false) znovu neprida.
-- =========================================================
DO $$
DECLARE
  r     RECORD;
  m_id  INTEGER;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('VOŠ', 'přízemí', '127 WC zaměstnanci', NULL),
    ('VOŠ', 'přízemí', '123 WC zaměstnanci', NULL),
    ('VOŠ', 'přízemí', '122 WC zaměstnanci', NULL),
    ('VOŠ', 'přízemí', '114V', NULL),
    ('VOŠ', 'přízemí', '117V', NULL),
    ('VOŠ', 'přízemí', '118V', NULL),
    ('VOŠ', 'přízemí', '119V', NULL),
    ('VOŠ', 'přízemí', '120V', NULL),
    ('VOŠ', 'přízemí', '121V', NULL),
    ('VOŠ', 'přízemí', 'jídelna', 'jídelna'),
    ('VOŠ', 'přízemí', '111 školník', NULL),
    ('VOŠ', 'přízemí', '110 rozvodna', NULL),
    ('VOŠ', 'přízemí', 'WC dívky', NULL),
    ('VOŠ', 'přízemí', 'šatna', 'šatny VOŠ'),
    ('VOŠ', 'přízemí', 'chodba', NULL),
    ('VOŠ', '2. patro', '204V', '204V'),
    ('VOŠ', '2. patro', '205V', '205V'),
    ('VOŠ', '2. patro', '207V', '207V'),
    ('VOŠ', '2. patro', '208V', '208V'),
    ('VOŠ', '2. patro', '209V', '209V'),
    ('VOŠ', '2. patro', '211V', NULL),
    ('VOŠ', '2. patro', '212V', NULL),
    ('VOŠ', '2. patro', '223 TV', NULL),
    ('VOŠ', '2. patro', 'aula', 'aula'),
    ('VOŠ', '2. patro', '222 WC zaměstnanci', NULL),
    ('VOŠ', '2. patro', '213 WC muži', NULL),
    ('VOŠ', '2. patro', 'chodba', NULL),
    ('VOŠ', '3. patro', '304V', '304V'),
    ('VOŠ', '3. patro', '305V', '305V'),
    ('VOŠ', '3. patro', '306V', '306V'),
    ('VOŠ', '3. patro', '308V', NULL),
    ('VOŠ', '3. patro', '309V', '309V'),
    ('VOŠ', '3. patro', '310V', '310V'),
    ('VOŠ', '3. patro', '320 WC zaměstnanci', NULL),
    ('VOŠ', '3. patro', '312 WC muži', NULL),
    ('VOŠ', '3. patro', '319 úklid', NULL),
    ('VOŠ', '3. patro', 'chodba', NULL),
    ('VOŠ', '4. patro', '404V', '404V'),
    ('VOŠ', '4. patro', '405V', '405V'),
    ('VOŠ', '4. patro', '406V', NULL),
    ('VOŠ', '4. patro', '408V', NULL),
    ('VOŠ', '4. patro', '409V', '409V'),
    ('VOŠ', '4. patro', '410V', NULL),
    ('VOŠ', '4. patro', '411V', NULL),
    ('VOŠ', '4. patro', 'ATE', 'ATE'),
    ('VOŠ', '4. patro', 'WC', NULL),
    ('VOŠ', '4. patro', 'chodba', NULL),
    ('Školka', 'přízemí', '1C', NULL),
    ('Školka', 'přízemí', '101', NULL),
    ('Školka', 'přízemí', '129', NULL),
    ('Školka', 'přízemí', '149', NULL),
    ('Školka', 'přízemí', '150', NULL),
    ('Školka', 'přízemí', '151', NULL),
    ('Školka', 'přízemí', 'Info', NULL),
    ('Školka', 'přízemí', 'Šatna', 'šatny školka'),
    ('Školka', '2. patro', '201', NULL),
    ('Školka', '2. patro', '202', NULL),
    ('Školka', '2. patro', '203', NULL),
    ('Školka', '2. patro', '204', NULL),
    ('Školka', '2. patro', '205', NULL),
    ('Školka', '2. patro', '207', NULL),
    ('Školka', '2. patro', '208', NULL),
    ('Školka', '2. patro', '209', NULL),
    ('Školka', '2. patro', '216', NULL),
    ('Školka', '2. patro', '217', NULL),
    ('Školka', 'přízemí', 'WC zaměstnanci', NULL),
    ('Školka', 'přízemí', 'WC dívky', NULL),
    ('Školka', 'přízemí', 'WC muži', NULL),
    ('Školka', '2. patro', 'WC dívky', NULL),
    ('Věž', 'přízemí', '101–108 vedení', NULL),
    ('Věž', 'přízemí', '108 sborovna', NULL),
    ('Věž', 'přízemí', '113', NULL),
    ('Věž', 'přízemí', '114', NULL),
    ('Věž', 'přízemí', '116 školník', NULL),
    ('Věž', 'přízemí', 'recepce', 'recepce'),
    ('Věž', 'přízemí', 'vestibul', 'vestibul'),
    ('Věž', 'přízemí', 'papírnictví', NULL),
    ('Věž', 'přízemí', 'šatny', 'šatny hlavní'),
    ('Věž', 'přízemí', 'WC zaměstnanci', NULL),
    ('Věž', '2. patro', '243', NULL),
    ('Věž', '2. patro', '248', NULL),
    ('Věž', '2. patro', '254', '254'),
    ('Věž', '2. patro', '255', NULL),
    ('Věž', '2. patro', '1.E', NULL),
    ('Věž', '2. patro', '2.A', NULL),
    ('Věž', '2. patro', '2.B', NULL),
    ('Věž', '2. patro', 'spisovna', NULL),
    ('Věž', '2. patro', 'WC ženy', NULL),
    ('Věž', '3. patro', '358', '358'),
    ('Věž', '3. patro', '364', '364'),
    ('Věž', '3. patro', '365', NULL),
    ('Věž', '3. patro', '367', NULL),
    ('Věž', '3. patro', '2.C', NULL),
    ('Věž', '3. patro', '2.D', NULL),
    ('Věž', '3. patro', '2.E', NULL),
    ('Věž', '3. patro', 'spisovna', NULL),
    ('Věž', '3. patro', 'WC muži', NULL),
    ('Hlavní budova', 'přízemí', 'WC muži', NULL),
    ('Hlavní budova', 'přízemí', 'sklad', NULL),
    ('Hlavní budova', 'přízemí', '1.A', NULL),
    ('Hlavní budova', 'přízemí', '1.B', NULL),
    ('Hlavní budova', 'přízemí', '125', '125'),
    ('Hlavní budova', 'přízemí', '126', '126'),
    ('Hlavní budova', 'přízemí', '128', NULL),
    ('Hlavní budova', 'přízemí', '1.D', NULL),
    ('Hlavní budova', 'přízemí', 'tělocvična', NULL),
    ('Hlavní budova', '2. patro', 'WC ženy', NULL),
    ('Hlavní budova', '2. patro', '3.A', NULL),
    ('Hlavní budova', '2. patro', '3.B', NULL),
    ('Hlavní budova', '2. patro', '3.C', NULL),
    ('Hlavní budova', '2. patro', '3.D', NULL),
    ('Hlavní budova', '2. patro', '3.E', NULL),
    ('Hlavní budova', '2. patro', '231', NULL),
    ('Hlavní budova', '2. patro', '234', NULL),
    ('Hlavní budova', '3. patro', 'WC ženy', NULL),
    ('Hlavní budova', '3. patro', '4.A', NULL),
    ('Hlavní budova', '3. patro', '4.B', NULL),
    ('Hlavní budova', '3. patro', '4.C', NULL),
    ('Hlavní budova', '3. patro', '4.D', NULL),
    ('Hlavní budova', '3. patro', '339', NULL),
    ('Hlavní budova', '3. patro', '344', NULL),
    ('Ostatní', NULL, 'koridor', 'koridor'),
    ('Školka', 'přízemí', 'chodba', NULL),
    ('Školka', '2. patro', 'chodba', NULL),
    ('Věž', 'přízemí', 'chodba', NULL),
    ('Věž', '2. patro', 'chodba', NULL),
    ('Věž', '3. patro', 'chodba', NULL),
    ('Hlavní budova', 'přízemí', 'chodba', NULL),
    ('Hlavní budova', '2. patro', 'chodba', NULL),
    ('Hlavní budova', '3. patro', 'chodba', NULL)
  ) AS v(budova, patro, nazev, stary_nazev)
  LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM mistnosti
      WHERE budova = r.budova AND patro IS NOT DISTINCT FROM r.patro AND lower(nazev) = lower(r.nazev)
    );
    m_id := NULL;
    IF r.stary_nazev IS NOT NULL THEN
      SELECT id INTO m_id FROM mistnosti
      WHERE budova IS NULL AND lower(nazev) = lower(r.stary_nazev)
      ORDER BY aktivni DESC, id LIMIT 1;
    END IF;
    IF m_id IS NOT NULL THEN
      UPDATE mistnosti SET budova = r.budova, patro = r.patro, nazev = r.nazev, aktivni = TRUE WHERE id = m_id;
    ELSE
      INSERT INTO mistnosti (nazev, budova, patro) VALUES (r.nazev, r.budova, r.patro);
    END IF;
  END LOOP;
END $$;

-- Nazev mistnosti pro zobrazeni. Kdyz je stejny nazev vickrat (napr. "WC muzi"
-- na 2. i 3. patre), prida se budova a patro: "WC muzi (VOS, 2. patro)".
CREATE OR REPLACE FUNCTION mistnost_popisek(m_id INTEGER) RETURNS TEXT
LANGUAGE sql STABLE AS $$
  SELECT CASE
    WHEN m.budova IS NOT NULL AND EXISTS (
      SELECT 1 FROM mistnosti x
      WHERE x.id <> m.id AND x.aktivni AND lower(x.nazev) = lower(m.nazev)
    )
    THEN m.nazev || ' (' || m.budova || COALESCE(', ' || m.patro, '') || ')'
    ELSE m.nazev
  END
  FROM mistnosti m WHERE m.id = m_id
$$;

INSERT INTO kategorie (nazev, napoveda)
SELECT nazev, napoveda FROM (VALUES
  ('IT a technika', 'projektory, PC, Wi-Fi'),
  ('Nábytek', 'židle, stoly, rolety'),
  ('Elektro a osvětlení', 'zásuvky, světla'),
  ('Voda a sanita', 'kohoutky, WC'),
  ('Ostatní', NULL)
) AS v(nazev, napoveda)
WHERE NOT EXISTS (SELECT 1 FROM kategorie);
