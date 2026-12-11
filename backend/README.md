# Fixly – backend

Node.js + Express 5 + PostgreSQL (Neon). Přihlášení přes JWT token.

## Spuštění

1. Nainstalujte [Node.js](https://nodejs.org) (verze LTS).
2. Ve složce `backend` vytvořte soubor `.env` podle `.env.example`
   (adresa databáze z Neonu a tajný klíč `JWT_SECRET`).
3. V terminálu ve složce `backend`:

   ```bash
   npm install          # stáhne knihovny (jen poprvé)
   npm run db:migrate   # vytvoří / aktualizuje tabulky (podle schema.sql)
   npm run db:testdata -- --ano   # (nepovinné) testovací účty a hlášení, heslo Test1234
   npm run dev          # spustí server na http://localhost:5000
   ```

4. Web otevřete přes **Live Server** (VS Code) – adresa `http://127.0.0.1:5500/...`.
   Web podle adresy pozná, že má používat backend na `localhost:5000`.
   Když web otevřete přímo ze souboru (dvojklikem), běží v ukázkovém režimu bez backendu.

### První správce

Nový účet je vždy běžný uživatel. Prvního správce vytvoříte tak, že se
v aplikaci zaregistrujete a pak spustíte:

```bash
npm run db:spravce -- vas@email.cz
```

Další správce už schvaluje správce v aplikaci (Nastavení → Žádosti o roli správce).

## Databáze

Celé schéma je v `schema.sql`. Skript jde spustit kolikrát chcete – nic nesmaže,
jen doplní chybějící tabulky a sloupce a převede starší verzi databáze
(např. přidá stav `slouceno`, převede časy na `TIMESTAMPTZ`).

| Tabulka | Obsah |
| --- | --- |
| `uzivatele` | účty; `role`: `janitor` / `admin` = správce, cokoli jiného = uživatel |
| `mistnosti`, `kategorie` | číselníky, mažou se jen „naoko“ (`aktivni = false`) |
| `hlaseni` | závady; `stav`: `nove`, `v_reseni`, `vyreseno`, `zamitnuto`, `slouceno` |
| `komentare` | komentáře (vidí nahlašovatel i správce) |
| `poznamky` | interní poznámky správců |
| `historie` | historie změn hlášení |
| `mam_to_taky` | kdo další má stejný problém |
| `oznameni` | oznámení ve zvonečku (`text` = hotové HTML, hodnoty ošetřené) |
| `oznameni_skola` | banner pro celou školu |
| `zadosti_o_roli` | žádosti o roli správce |

## API

Všechny adresy začínají `/api`. Chráněné adresy chtějí hlavičku
`Authorization: Bearer <token>`. Chyby vrací `{ "error": "česká hláška" }`.

### Přihlášení a profil
| Metoda | Adresa | Popis |
| --- | --- | --- |
| POST | `/auth/register` | `{ jmeno, email, heslo }` → `{ token, user }` (jen školní e-mail, viz `SKOLNI_DOMENA`) |
| POST | `/auth/login` | `{ email, heslo }` → `{ token, user }` |
| GET | `/auth/me` | můj profil |
| PATCH | `/auth/me` | `{ jmeno?, email?, telefon?, foto?, upozorneni_stav?, upozorneni_komentare? }` |
| POST | `/auth/heslo` | `{ stare_heslo, nove_heslo }` |
| POST | `/auth/zapomenute-heslo` | `{ email, web? }` → pošle e-mail s odkazem (odpověď je vždy stejná, max. 1 e-mail za minutu) |
| POST | `/auth/obnova-hesla/overit` | `{ kod }` → `{ platny, email }` nebo chyba, když odkaz vypršel |
| POST | `/auth/obnova-hesla` | `{ kod, heslo }` → nové heslo; dřívější přihlášení na všech zařízeních přestanou platit |

### Hlášení
| Metoda | Adresa | Kdo | Popis |
| --- | --- | --- | --- |
| GET | `/reports` | přihlášený | seznam (bez fotek) |
| POST | `/reports` | přihlášený | `{ titulek, mistnost \| mistnost_id, kategorie \| kategorie_id, popis?, foto? }` |
| GET | `/reports/:id` | přihlášený | detail i s fotkou, komentáři, historií (a poznámkami pro správce) |
| PATCH | `/reports/:id` | autor | úprava, dokud je hlášení nové |
| DELETE | `/reports/:id` | autor | stažení, dokud je hlášení nové |
| POST | `/reports/:id/potvrzeni` | autor | `{ funguje: true }` nebo `{ funguje: false, text }` (znovu otevře) |
| PATCH | `/reports/:id/sprava` | správce | `{ stav?, priorita?, prirazeno?, planovano? }` |
| PATCH | `/reports/:id/stav` | správce | `{ stav }` (původní endpoint) |
| POST | `/reports/:id/sloucit` | správce | `{ cil_id }` – sloučí duplicitu |
| POST / DELETE | `/reports/:id/mam-to-taky` | přihlášený | „Mám to taky“ / zrušit |
| GET / POST | `/reports/:id/komentare` | přihlášený | `{ obsah }` |
| GET / POST | `/reports/:id/poznamky` | správce | `{ obsah }` |
| GET | `/reports/mistnosti`, `/reports/kategorie` | kdokoli | číselníky |
| POST | `/reports/mistnosti`, `/reports/kategorie` | správce | `{ nazev }`, `{ nazev, napoveda? }` |
| DELETE | `/reports/mistnosti/:id`, `/reports/kategorie/:id` | správce | smazání |

### Oznámení
| Metoda | Adresa | Popis |
| --- | --- | --- |
| GET | `/notifications` | moje oznámení |
| GET | `/notifications/neprectene-pocet` | `{ pocet }` |
| PATCH | `/notifications/:id/precteno` | přečteno |
| POST | `/notifications/precteno-vse` | vše přečteno |
| DELETE | `/notifications/:id` | smazat jedno |
| DELETE | `/notifications` | smazat vše |

### Ostatní
| Metoda | Adresa | Kdo | Popis |
| --- | --- | --- | --- |
| GET | `/bootstrap?hlaseni=ID` | přihlášený | vše pro stránku webu najednou (volitelně i detail hlášení) |
| GET | `/spravci` | správce | seznam správců |
| DELETE | `/spravci/:id` | správce | odebrat roli správce |
| GET | `/skola/oznameni` | přihlášený | aktuální oznámení pro školu |
| PUT / DELETE | `/skola/oznameni` | správce | `{ titulek, text }` / odstranit |
| GET | `/zadosti` | přihlášený | správce všechny, ostatní své |
| POST | `/zadosti` | uživatel | `{ duvod }` (pozice je vždy „Správce“) |
| DELETE | `/zadosti/moje` | uživatel | zrušit čekající žádost |
| PATCH | `/zadosti/:id` | správce | `{ stav: "approved" \| "rejected" }` |
| GET | `/ping` | kdokoli | test spojení s databází |

## Obnova zapomenutého hesla (e-maily)

Přihlášení → „Zapomněli jste heslo?“ → e-mail s odkazem → stránka `noveHeslo.html?kod=…`.
Odkaz platí 1 hodinu a jen jednou; v tabulce `obnova_hesla` je uložený jen otisk (SHA-256) kódu.

E-maily posílá služba [Resend](https://resend.com) (zdarma 3 000 e-mailů měsíčně):

1. Na Resendu: **Domains → Add domain** → `getfixly.site`. Resend ukáže několik DNS záznamů
   (TXT a MX), ty vložte do nastavení DNS u registrátora domény a počkejte na „Verified“.
2. **API Keys → Create API key** (stačí oprávnění *Sending access*).
3. Do `.env` doplňte:
   ```
   RESEND_API_KEY=re_...
   EMAIL_OD=Fixly <noreply@getfixly.site>
   ```

Bez `RESEND_API_KEY` se e-mail neodešle – odkaz se vypíše do konzole serveru,
takže obnovu jde vyzkoušet i na vlastním počítači.

## Co zatím chybí

- **Push notifikace při zavřené aplikaci** (Web Push) – teď se upozornění ukazují
  při otevření aplikace.
