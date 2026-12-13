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
| `dokumentace/` | technická dokumentace a uživatelská příručka |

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

- [Technická dokumentace](dokumentace/Fixly_dokumentace.docx)
- [Uživatelská příručka](dokumentace/Fixly_uzivatelska_prirucka.docx)
- Databázové schéma: [backend/schema.sql](backend/schema.sql)
