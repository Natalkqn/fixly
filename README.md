# Fixly

Webová aplikace pro nahlašování a správu poruch ve škole (OA a VOŠ Valašské Meziříčí).
Žáci a zaměstnanci nahlašují závady, školník a správce IT je řeší až do opravy.

Školní projekt, 4.D, 2026/2027 – Natálie Táborská, Josef Burdík. Vedoucí práce: Martin Krutílek.

Aplikace běží na [getfixly.site](https://getfixly.site).

## Technologie

- **Frontend:** HTML5, CSS3, JavaScript (bez frameworku), PWA (instalace na plochu telefonu)
- **Backend:** Node.js + Express 5, přihlášení přes JWT
- **Databáze:** PostgreSQL (Neon)

## Struktura

| Složka / soubor | Obsah |
| --- | --- |
| `index.html` | úvodní načítací obrazovka |
| `pages/` | stránky aplikace (`uzivatel*` = ohlašovatel, `spravce*` = správce) |
| `css/`, `css/pages/` | společné styly a styly jednotlivých stránek |
| `js/`, `js/pages/` | společné skripty a skripty jednotlivých stránek |
| `img/` | ikony a obrázky |
| `sw.js`, `manifest.webmanifest` | offline režim a instalace aplikace |
| `backend/` | server (API) a databázové skripty – viz [backend/README.md](backend/README.md) |
| `dokumentace/` | seminární práce, uživatelská příručka, ER diagram a drátěné modely |

## Spuštění

Postup je v [backend/README.md](backend/README.md):

```bash
cd backend
npm install
npm run db:migrate             # vytvoří tabulky a výchozí místnosti a kategorie
npm run db:testdata -- --ano   # (nepovinné) testovací účty a hlášení, heslo Test1234
npm run dev                    # server na http://localhost:5000
```

Web pak otevřete přes Live Server (VS Code). Když web otevřete přímo ze souboru,
běží v ukázkovém režimu bez backendu.

## Dokumentace

- [Technická dokumentace](dokumentace/01_Seminarni_prace/Fixly_dokumentace.docx)
- [Uživatelská příručka](dokumentace/02_Uzivatelska_prirucka/Fixly_uzivatelska_prirucka.docx)
- [ER diagram](dokumentace/03_ER_diagram/Fixly_ER_diagram_drawio.png)
- [Drátěné modely](dokumentace/04_Dratene_modely/)
- Databázové schéma: [backend/schema.sql](backend/schema.sql)
