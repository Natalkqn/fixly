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

INSERT INTO kategorie (nazev, napoveda)
SELECT nazev, napoveda FROM (VALUES
  ('IT a technika', 'projektory, PC, Wi-Fi'),
  ('Nábytek', 'židle, stoly, rolety'),
  ('Elektro a osvětlení', 'zásuvky, světla'),
  ('Voda a sanita', 'kohoutky, WC'),
  ('Ostatní', NULL)
) AS v(nazev, napoveda)
WHERE NOT EXISTS (SELECT 1 FROM kategorie);
