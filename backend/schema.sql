-- =========================================================
-- Fixly – databázové schéma (PostgreSQL / Neon)
--
-- Spuštění:  npm run db:migrate
--            (nebo celý soubor vložit do SQL editoru v Neonu)
--
-- Skript jde spustit kolikrát chcete a NIC NESMAŽE:
-- chybějící tabulky vytvoří, chybějící sloupce doplní
-- a starší verzi databáze převede na aktuální.
-- =========================================================


-- ---------- Uživatelé ----------
-- role: 'janitor' (školník / správce), 'admin' (administrátor),
--       cokoli jiného = běžný uživatel (výchozí 'user')
CREATE TABLE IF NOT EXISTS uzivatele (
  id            SERIAL PRIMARY KEY,
  jmeno         TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  heslo_hash    TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user'
);
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS telefon              TEXT;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS foto                 TEXT;      -- profilovka jako data URL (malý JPEG)
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS pozice               TEXT;      -- např. „Správce IT“
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS upozorneni_stav      BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS upozorneni_komentare BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS vytvoreno_at         TIMESTAMPTZ NOT NULL DEFAULT NOW();
-- kdy bylo heslo naposledy obnoveno přes e-mail; přihlášení (tokeny) vydaná dřív přestanou platit
ALTER TABLE uzivatele ADD COLUMN IF NOT EXISTS heslo_obnoveno_at    TIMESTAMPTZ;


-- ---------- Obnova zapomenutého hesla ----------
-- Odkaz z e-mailu obsahuje náhodný kód; v databázi je uložený jen jeho otisk (SHA-256),
-- takže kdo by viděl databázi, odkaz z ní nesestaví. Kód platí 1 hodinu a jen jednou.
CREATE TABLE IF NOT EXISTS obnova_hesla (
  id            SERIAL PRIMARY KEY,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  kod_hash      TEXT NOT NULL UNIQUE,
  plati_do      TIMESTAMPTZ NOT NULL,
  pouzito_at    TIMESTAMPTZ,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Místnosti a kategorie (spravuje správce) ----------
-- Mažou se jen „naoko“ (aktivni = false), aby starým hlášením zůstal název.
CREATE TABLE IF NOT EXISTS mistnosti (
  id     SERIAL PRIMARY KEY,
  nazev  TEXT NOT NULL
);
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS aktivni BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS budova  TEXT;   -- např. „VOŠ" (prázdné = zatím nezařazená)
ALTER TABLE mistnosti ADD COLUMN IF NOT EXISTS patro   TEXT;   -- např. „2. patro"
-- Stejný název smí být v jiné budově / na jiném patře (např. „WC muži")
ALTER TABLE mistnosti DROP CONSTRAINT IF EXISTS mistnosti_nazev_key;
CREATE UNIQUE INDEX IF NOT EXISTS mistnosti_misto_nazev_idx
  ON mistnosti (COALESCE(budova, ''), COALESCE(patro, ''), nazev);

CREATE TABLE IF NOT EXISTS kategorie (
  id     SERIAL PRIMARY KEY,
  nazev  TEXT NOT NULL
);
ALTER TABLE kategorie ADD COLUMN IF NOT EXISTS napoveda TEXT;               -- např. „projektory, PC, Wi-Fi“
ALTER TABLE kategorie ADD COLUMN IF NOT EXISTS aktivni  BOOLEAN NOT NULL DEFAULT TRUE;


-- ---------- Hlášení závad ----------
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
-- Místo může být i „Jiné místo…“ napsané rukou a popis je nepovinný
ALTER TABLE hlaseni ALTER COLUMN mistnost_id DROP NOT NULL;
ALTER TABLE hlaseni ALTER COLUMN popis DROP NOT NULL;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS mistnost_vlastni  TEXT;                       -- ručně napsané místo
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS priorita          TEXT NOT NULL DEFAULT 'stredni';  -- nizka / stredni / vysoka
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS prirazeno         TEXT;                       -- jméno správce nebo „Externí firma“
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS planovano         DATE;                       -- plánovaný termín opravy
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS foto              TEXT;                       -- první fotka závady jako data URL (JPEG)
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS fotky             TEXT[];                     -- všechny fotky závady (nejvýš 5)
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS vyreseno_at       TIMESTAMPTZ;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS potvrzeno         BOOLEAN;                    -- nahlašovatel potvrdil opravu
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS znovu_otevreno    BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS slouceno_do       INTEGER REFERENCES hlaseni(id);
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS stazeno           BOOLEAN NOT NULL DEFAULT FALSE;  -- nahlašovatel hlášení stáhl
ALTER TABLE hlaseni ADD COLUMN IF NOT EXISTS aktualizovano_at  TIMESTAMPTZ NOT NULL DEFAULT NOW();


-- ---------- Komentáře (vidí nahlašovatel i správce) ----------
CREATE TABLE IF NOT EXISTS komentare (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  obsah         TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Interní poznámky správců (nahlašovatel je nevidí) ----------
CREATE TABLE IF NOT EXISTS poznamky (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  obsah         TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Historie změn hlášení ----------
CREATE TABLE IF NOT EXISTS historie (
  id            SERIAL PRIMARY KEY,
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  text          TEXT NOT NULL,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- „Mám to taky“ – kdo další má stejný problém ----------
CREATE TABLE IF NOT EXISTS mam_to_taky (
  hlaseni_id    INTEGER NOT NULL REFERENCES hlaseni(id) ON DELETE CASCADE,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (hlaseni_id, uzivatel_id)
);


-- ---------- Oznámení v aplikaci (zvoneček) ----------
-- text = hotový text oznámení (HTML, hodnoty jsou už ošetřené),
-- odkaz = kam oznámení vede, když nepatří k hlášení
CREATE TABLE IF NOT EXISTS oznameni (
  id            SERIAL PRIMARY KEY,
  uzivatel_id   INTEGER NOT NULL REFERENCES uzivatele(id) ON DELETE CASCADE,
  hlaseni_id    INTEGER REFERENCES hlaseni(id) ON DELETE CASCADE,
  typ           TEXT NOT NULL,
  autor_jmeno   TEXT,
  precteno      BOOLEAN NOT NULL DEFAULT FALSE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE oznameni ALTER COLUMN hlaseni_id DROP NOT NULL;   -- např. žádost o roli k hlášení nepatří
ALTER TABLE oznameni ALTER COLUMN autor_jmeno DROP NOT NULL;  -- např. „nové hlášení“ nemá autora akce
ALTER TABLE oznameni ADD COLUMN IF NOT EXISTS text  TEXT;
ALTER TABLE oznameni ADD COLUMN IF NOT EXISTS odkaz TEXT;


-- ---------- Oznámení pro celou školu (banner na hlavní stránce) ----------
CREATE TABLE IF NOT EXISTS oznameni_skola (
  id            SERIAL PRIMARY KEY,
  titulek       TEXT NOT NULL,
  text          TEXT NOT NULL,
  autor_id      INTEGER REFERENCES uzivatele(id) ON DELETE SET NULL,
  aktivni       BOOLEAN NOT NULL DEFAULT TRUE,
  vytvoreno_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


-- ---------- Žádosti o roli správce ----------
-- stav: 'pending' (čeká), 'approved' (schváleno), 'rejected' (zamítnuto)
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
-- Převod starší verze databáze
-- =========================================================
DO $$
DECLARE
  r        RECORD;
  vychozi  TEXT;
BEGIN
  -- 1) Staré kontroly (CHECK) hodnot role / stavu / priority zrušíme,
  --    přibyly nové hodnoty (např. stav 'slouceno'). Nové kontroly se přidají níže.
  FOR r IN
    SELECT c.conrelid::regclass AS tabulka, c.conname
    FROM pg_constraint c
    WHERE c.contype = 'c'
      AND c.conrelid IN ('uzivatele'::regclass, 'hlaseni'::regclass)
      AND pg_get_constraintdef(c.oid) ~* '(role|stav|priorita)'
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tabulka, r.conname);
  END LOOP;

  -- 2) Sloupce role a stav převedeme na obyčejný text (kdyby byly enum / varchar)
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

  -- Nový účet musí mít nějakou výchozí roli
  IF (SELECT column_default FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'uzivatele' AND column_name = 'role') IS NULL THEN
    ALTER TABLE uzivatele ALTER COLUMN role SET DEFAULT 'user';
  END IF;

  -- 3) Časy bez časového pásma převedeme na TIMESTAMPTZ
  --    (jinak by se na počítači v ČR zobrazovaly o hodinu či dvě posunuté)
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

  -- 4) Kontroly povolených hodnot
  ALTER TABLE hlaseni ADD CONSTRAINT hlaseni_stav_check
    CHECK (stav IN ('nove', 'v_reseni', 'vyreseno', 'zamitnuto', 'slouceno'));
  ALTER TABLE hlaseni ADD CONSTRAINT hlaseni_priorita_check
    CHECK (priorita IN ('nizka', 'stredni', 'vysoka'));
END $$;


-- Starší hlášení s jednou fotkou → pole fotek
UPDATE hlaseni SET fotky = ARRAY[foto] WHERE foto IS NOT NULL AND fotky IS NULL;


-- =========================================================
-- Indexy (rychlejší hledání)
-- =========================================================
CREATE INDEX IF NOT EXISTS hlaseni_uzivatel_idx   ON hlaseni (uzivatel_id);
CREATE INDEX IF NOT EXISTS komentare_hlaseni_idx  ON komentare (hlaseni_id);
CREATE INDEX IF NOT EXISTS poznamky_hlaseni_idx   ON poznamky (hlaseni_id);
CREATE INDEX IF NOT EXISTS historie_hlaseni_idx   ON historie (hlaseni_id);
CREATE INDEX IF NOT EXISTS oznameni_uzivatel_idx  ON oznameni (uzivatel_id);
CREATE INDEX IF NOT EXISTS zadosti_uzivatel_idx   ON zadosti_o_roli (uzivatel_id);
CREATE INDEX IF NOT EXISTS obnova_uzivatel_idx    ON obnova_hesla (uzivatel_id);


-- =========================================================
-- Výchozí místnosti a kategorie (jen do prázdné databáze)
-- =========================================================
INSERT INTO mistnosti (nazev)
SELECT nazev FROM (VALUES
  ('125'), ('126'), ('1A-P'), ('1B-P'), ('1C-P'), ('1D-P'), ('1E-P'), ('204V'),
  ('205V'), ('207V'), ('208V'), ('209V'), ('217'), ('218'), ('254'), ('2A-P'),
  ('2B-P'), ('2C'), ('2D'), ('2E-P'), ('304V'), ('305V'), ('306V'), ('309V'),
  ('310V'), ('358'), ('364'), ('3A-P'), ('3B-P'), ('3C'), ('3D-P'), ('3E-P'),
  ('404V'), ('405V'), ('409V'), ('4A-P'), ('4B-P'), ('4C-P'), ('4D-P'), ('ATE'),
  ('aula'), ('FF-P'), ('INFO'), ('P128'), ('P129'), ('P149'), ('P208'), ('P209'),
  ('P344'), ('P8/9'), ('TV1'), ('TV2'), ('TV3'), ('TV-P'), ('TV-S'), ('VOŠ1'),
  ('VOŠ2'), ('VOŠ3'), ('vestibul'), ('koridor'), ('recepce'), ('sekretariát'), ('WC hlavní přízemí'), ('WC hlavní 1.patro'),
  ('WC hlavní 2. patro'), ('WC zaměstnanci'), ('WC věž 1.patro'), ('WC věž 2.patro'), ('WC TV'), ('WC školka'), ('kabinet hlavní přízemí'), ('kabinet věž 1.patro'),
  ('kabinet věž 2.patro'), ('kabinet hlavní 1.patro'), ('kabinet hlavní 2.patro'), ('kabinet TV'), ('kabinet školka'), ('jídelna'), ('WC VOŠ'), ('šatny školka'),
  ('šatny hlavní'), ('šatny VOŠ')
) AS v(nazev)
WHERE NOT EXISTS (SELECT 1 FROM mistnosti);

-- =========================================================
-- Rozdělení místností: budova → patro → místnost
-- VOŠ a OA – Školka, Hlavní budova, Pavilon (podle obchůzky školy). Stejně pojmenovaná nezařazená místnost (např. „204V")
-- se jen zařadí, takže stará hlášení zůstanou u ní.
-- Smazanou místnost (aktivni = false) znovu nepřidá.
-- =========================================================
DO $$
DECLARE
  r     RECORD;
  m_id  INTEGER;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('VOŠ', '1. patro', '127 WC zaměstnanci', NULL),
    ('VOŠ', '1. patro', '123 WC zaměstnanci', NULL),
    ('VOŠ', '1. patro', '122 WC zaměstnanci', NULL),
    ('VOŠ', '1. patro', '114V', NULL),
    ('VOŠ', '1. patro', '117V', NULL),
    ('VOŠ', '1. patro', '118V', NULL),
    ('VOŠ', '1. patro', '119V', NULL),
    ('VOŠ', '1. patro', '120V', NULL),
    ('VOŠ', '1. patro', '121V', NULL),
    ('VOŠ', '1. patro', 'jídelna', 'jídelna'),
    ('VOŠ', '1. patro', '111 školník', NULL),
    ('VOŠ', '1. patro', '110 rozvodna', NULL),
    ('VOŠ', '1. patro', 'WC dívky', NULL),
    ('VOŠ', '1. patro', 'šatna', 'šatny VOŠ'),
    ('VOŠ', '1. patro', 'chodba', NULL),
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
    ('Školka', '1. patro', '1C', NULL),
    ('Školka', '1. patro', '101', NULL),
    ('Školka', '1. patro', '129', NULL),
    ('Školka', '1. patro', '149', NULL),
    ('Školka', '1. patro', '150', NULL),
    ('Školka', '1. patro', '151', NULL),
    ('Školka', '1. patro', 'Info', NULL),
    ('Školka', '1. patro', 'Šatna', 'šatny školka'),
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
    ('Školka', '1. patro', 'WC zaměstnanci', NULL),
    ('Školka', '1. patro', 'WC dívky', NULL),
    ('Školka', '1. patro', 'WC muži', NULL),
    ('Školka', '2. patro', 'WC dívky', NULL),
    ('Hlavní budova', '1. patro', '101–108 vedení', NULL),
    ('Hlavní budova', '1. patro', '108 sborovna', NULL),
    ('Hlavní budova', '1. patro', '113', NULL),
    ('Hlavní budova', '1. patro', '114', NULL),
    ('Hlavní budova', '1. patro', '116 školník', NULL),
    ('Hlavní budova', '1. patro', 'recepce', 'recepce'),
    ('Hlavní budova', '1. patro', 'vestibul', 'vestibul'),
    ('Hlavní budova', '1. patro', 'papírnictví', NULL),
    ('Hlavní budova', '1. patro', 'šatny', 'šatny hlavní'),
    ('Hlavní budova', '1. patro', 'WC zaměstnanci', NULL),
    ('Hlavní budova', '2. patro', '243', NULL),
    ('Hlavní budova', '2. patro', '248', NULL),
    ('Hlavní budova', '2. patro', '254', '254'),
    ('Hlavní budova', '2. patro', '255', NULL),
    ('Hlavní budova', '2. patro', '1.E', NULL),
    ('Hlavní budova', '2. patro', '2.A', NULL),
    ('Hlavní budova', '2. patro', '2.B', NULL),
    ('Hlavní budova', '2. patro', 'spisovna', NULL),
    ('Hlavní budova', '2. patro', 'WC ženy', NULL),
    ('Hlavní budova', '3. patro', '358', '358'),
    ('Hlavní budova', '3. patro', '364', '364'),
    ('Hlavní budova', '3. patro', '365', NULL),
    ('Hlavní budova', '3. patro', '367 kabinet', NULL),
    ('Hlavní budova', '3. patro', '2.C', NULL),
    ('Hlavní budova', '3. patro', '2.D', NULL),
    ('Hlavní budova', '3. patro', '2.E', NULL),
    ('Hlavní budova', '3. patro', 'spisovna', NULL),
    ('Hlavní budova', '3. patro', 'WC muži', NULL),
    ('Pavilon', '1. patro', 'WC muži', NULL),
    ('Pavilon', '1. patro', 'sklad', NULL),
    ('Pavilon', '1. patro', '1.A', NULL),
    ('Pavilon', '1. patro', '1.B', NULL),
    ('Pavilon', '1. patro', '125', '125'),
    ('Pavilon', '1. patro', '126', '126'),
    ('Pavilon', '1. patro', '128', NULL),
    ('Pavilon', '1. patro', '1.D', NULL),
    ('Pavilon', '1. patro', 'tělocvična', NULL),
    ('Pavilon', '2. patro', 'WC ženy', NULL),
    ('Pavilon', '2. patro', '3.A', NULL),
    ('Pavilon', '2. patro', '3.B', NULL),
    ('Pavilon', '2. patro', '3.C', NULL),
    ('Pavilon', '2. patro', '3.D', NULL),
    ('Pavilon', '2. patro', '3.E', NULL),
    ('Pavilon', '2. patro', '231', NULL),
    ('Pavilon', '2. patro', '234', NULL),
    ('Pavilon', '3. patro', 'WC ženy', NULL),
    ('Pavilon', '3. patro', '4.A', NULL),
    ('Pavilon', '3. patro', '4.B', NULL),
    ('Pavilon', '3. patro', '4.C', NULL),
    ('Pavilon', '3. patro', '4.D', NULL),
    ('Pavilon', '3. patro', '339', NULL),
    ('Pavilon', '3. patro', '344', NULL)
  ) AS v(budova, patro, nazev, stary_nazev)
  LOOP
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM mistnosti
      WHERE budova = r.budova AND patro = r.patro AND lower(nazev) = lower(r.nazev)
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

-- Název místnosti pro zobrazení. Když je stejný název víckrát (např. „WC muži"
-- na 2. i 3. patře), přidá se budova a patro: „WC muži (VOŠ, 2. patro)".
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
