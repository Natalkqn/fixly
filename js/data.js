/* =========================================================
   Fixly – datová vrstva + ukázková data
   Všechny stránky čerpají odsud, takže si vždy odpovídají:
   seznam, detail, čísla na hlavní stránce i oznámení.

   Dva režimy:
   - ukázkový (stránka otevřená ze souboru): data níže, změny se ukládají v prohlížeči
   - s backendem (Fixly.config.apiUrl): js/server.js přepíše funkce níže tak,
     aby data četly ze serveru a změny posílaly na server. Stránky se nemění.

   Ukázková data mají data (datumy) počítaná od dneška, takže
   „Dnes", „Včera" apod. vždy sedí s historií i statistikami.
   ========================================================= */
(function () {
  "use strict";

  var Fixly = window.Fixly = window.Fixly || {};
  var esc = Fixly.esc;

  var STATUS = { nove: "Nové", reseni: "V řešení", vyreseno: "Vyřešené", zamitnuto: "Zamítnuté", slouceno: "Sloučené" };
  var PRIORITY = { nizka: "Nízká", stredni: "Střední", vysoka: "Vysoká" };
  var ROLE = { uzivatel: "Student / Uživatel", spravce: "Správce" };
  var EXTERNAL = "Externí firma";

  /* ---------- Pomocné funkce pro datumy ---------- */
  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function hoursAgo(h) {
    return new Date(Date.now() - h * 3600000).toISOString();
  }

  function daysAgo(d, hh, mm) {
    var x = new Date();
    x.setDate(x.getDate() - d);
    x.setHours(hh || 0, mm || 0, 0, 0);
    return x.toISOString();
  }

  /* Den ve tvaru "2026-11-21" (pro <input type="date">) */
  function ymd(date) {
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
  }

  function dayFromNow(d) {
    var x = new Date();
    x.setDate(x.getDate() + d);
    return ymd(x);
  }

  /* "2026-11-21" → "pá 21. 11." */
  function formatDay(day) {
    if (!day) return "";
    var d = new Date(day + "T12:00:00");
    var days = ["ne", "po", "út", "st", "čt", "pá", "so"];
    return days[d.getDay()] + " " + d.getDate() + ". " + (d.getMonth() + 1) + ".";
  }

  function formatWhen(iso) {
    var d = new Date(iso);
    var now = new Date();
    var diff = now - d;
    if (diff < 60 * 1000) return "Právě teď";
    if (diff < 60 * 60 * 1000) return "Před " + Math.floor(diff / 60000) + " min";

    var time = pad(d.getHours()) + ":" + pad(d.getMinutes());
    var sameDay = d.toDateString() === now.toDateString();
    var yesterday = new Date(now.getTime() - 86400000).toDateString() === d.toDateString();

    if (sameDay) return "Dnes v " + time;
    if (yesterday) return "Včera v " + time;
    return d.getDate() + ". " + (d.getMonth() + 1) + ".";
  }

  /* ---------- Místnosti a kategorie (spravuje správce) ---------- */
  var BASE_ROOMS = [
    "125", "126", "1A-P", "1B-P", "1C-P", "1D-P", "1E-P", "204V",
    "205V", "207V", "208V", "209V", "217", "218", "254", "2A-P",
    "2B-P", "2C", "2D", "2E-P", "304V", "305V", "306V", "309V",
    "310V", "358", "364", "3A-P", "3B-P", "3C", "3D-P", "3E-P",
    "404V", "405V", "409V", "4A-P", "4B-P", "4C-P", "4D-P", "ATE",
    "aula", "FF-P", "INFO", "P128", "P129", "P149", "P208", "P209",
    "P344", "P8/9", "TV1", "TV2", "TV3", "TV-P", "TV-S", "VOŠ1",
    "VOŠ2", "VOŠ3", "vestibul", "koridor", "recepce", "sekretariát", "WC hlavní přízemí", "WC hlavní 1.patro",
    "WC hlavní 2. patro", "WC zaměstnanci", "WC věž 1.patro", "WC věž 2.patro", "WC TV", "WC školka", "kabinet hlavní přízemí", "kabinet věž 1.patro",
    "kabinet věž 2.patro", "kabinet hlavní 1.patro", "kabinet hlavní 2.patro", "kabinet TV", "kabinet školka", "jídelna", "WC VOŠ", "šatny školka",
    "šatny hlavní", "šatny VOŠ"
  ];

  /* Rozdělení místností: budova → patro → místnost (zatím VOŠ).
     [patro, [místnosti], původní názvy, které se tím zařadí] */
  var BUILDING_ROOMS = {
    "VOŠ": [
      ["1. patro", ["127 WC zaměstnanci", "123 WC zaměstnanci", "122 WC zaměstnanci", "114V", "117V", "118V", "119V", "120V", "121V", "jídelna", "111 školník", "110 rozvodna", "WC dívky", "šatna", "chodba"]],
      ["2. patro", ["204V", "205V", "207V", "208V", "209V", "211V", "212V", "223 TV", "aula", "222 WC zaměstnanci", "213 WC muži", "chodba"]],
      ["3. patro", ["304V", "305V", "306V", "308V", "309V", "310V", "320 WC zaměstnanci", "312 WC muži", "319 úklid", "chodba"]],
      ["4. patro", ["404V", "405V", "406V", "408V", "409V", "410V", "411V", "ATE", "WC", "chodba"]]
    ],
    "Školka": [
      ["1. patro", ["1C", "101", "129", "149", "150", "151", "Info", "Šatna", "WC zaměstnanci", "WC dívky", "WC muži", "chodba"]],
      ["2. patro", ["201", "202", "203", "204", "205", "207", "208", "209", "216", "217", "WC dívky", "chodba"]]
    ],
    "Hlavní budova": [
      ["1. patro", ["101–108 vedení", "108 sborovna", "113", "114", "116 školník", "recepce", "vestibul", "papírnictví", "šatny", "WC zaměstnanci", "chodba"]],
      ["2. patro", ["243", "248", "254", "255", "1.E", "2.A", "2.B", "spisovna", "WC ženy", "chodba"]],
      ["3. patro", ["358", "364", "365", "367", "2.C", "2.D", "2.E", "spisovna", "WC muži", "chodba"]]
    ],
    "Pavilon": [
      ["1. patro", ["WC muži", "sklad", "1.A", "1.B", "125", "126", "128", "1.D", "tělocvična", "chodba"]],
      ["2. patro", ["WC ženy", "3.A", "3.B", "3.C", "3.D", "3.E", "231", "234", "chodba"]],
      ["3. patro", ["WC ženy", "4.A", "4.B", "4.C", "4.D", "339", "344", "chodba"]]
    ],
    "Ostatní": [
      ["", ["koridor"]]
    ]
  };
  var MOVED_ROOMS = ["204V", "205V", "207V", "208V", "209V", "304V", "305V", "306V", "309V", "310V", "404V", "405V", "409V", "ATE", "aula", "jídelna", "šatny VOŠ", "šatny školka", "recepce", "vestibul", "šatny hlavní", "254", "358", "364", "125", "126"];

  /* Staré nezařazené místnosti (BASE_ROOMS) se už nenabízejí */
  var BASE_ROOM_LIST = [];
  Object.keys(BUILDING_ROOMS).forEach(function (b) {
    BUILDING_ROOMS[b].forEach(function (f) {
      f[1].forEach(function (n) { BASE_ROOM_LIST.push({ name: n, building: b, floor: f[0] }); });
    });
  });

  /* Stejný název víckrát (např. „WC muži") → „WC muži (VOŠ, 2. patro)" */
  function roomLabels(list) {
    return list.map(function (r) {
      var dup = r.building && list.some(function (x) {
        return x !== r && x.name.toLowerCase() === r.name.toLowerCase();
      });
      return {
        label: dup ? r.name + " (" + r.building + (r.floor ? ", " + r.floor : "") + ")" : r.name,
        name: r.name, building: r.building || "", floor: r.floor || ""
      };
    });
  }

  var BASE_CATEGORIES = [
    { name: "IT a technika", hint: "projektory, PC, Wi-Fi" },
    { name: "Nábytek", hint: "židle, stoly, rolety" },
    { name: "Elektro a osvětlení", hint: "zásuvky, světla" },
    { name: "Voda a sanita", hint: "kohoutky, WC" },
    { name: "Ostatní", hint: "" }
  ];

  /* ---------- Správci (komu jde hlášení přiřadit) ---------- */
  var BASE_ADMINS = [
    { id: "a1", name: "Petr Novák", email: "novak@oavm.cz", position: "Správce" },
    { id: "a2", name: "Jan Dvořák", email: "dvorak@oavm.cz", position: "Správce" }
  ];

  /* ---------- Závady ----------
     supporters = kolik dalších lidí kliklo „Mám to taky" */
  var BASE_REPORTS = [
    { id: 1, title: "Nefunkční zásuvka u zadní lavice", room: "204V", category: "Elektro a osvětlení",
      status: "nove", priority: "stredni", assignedTo: null, mine: true, date: hoursAgo(3),
      description: "Zásuvka u zadní lavice nedává proud. Zkoušeli jsme dvě různá zařízení a ani jedno se nenabíjelo." },
    { id: 2, title: "Projektor nekomunikuje s kabelem", room: "304V", category: "IT a technika",
      status: "reseni", priority: "vysoka", assignedTo: "Jan Dvořák", mine: true, date: daysAgo(1, 14, 20),
      plannedDate: dayFromNow(2), supporters: 2,
      description: "Při připojení notebooku k projektoru přes HDMI kabel naskakuje hláška „No signal“. Zkoušeli jsme i jiný kabel, ale problém přetrvává." },
    { id: 3, title: "Rozbitá židle u počítačového stolu", room: "125", category: "Nábytek",
      status: "reseni", priority: "nizka", assignedTo: "Petr Novák", mine: true, date: daysAgo(2, 9, 0),
      plannedDate: dayFromNow(-1),
      description: "Židle se při sezení naklání na stranu a opěradlo je uvolněné." },
    { id: 4, title: "Zaseknutá roleta na okně", room: "304V", category: "Nábytek",
      status: "vyreseno", priority: "nizka", assignedTo: "Petr Novák", mine: true, date: daysAgo(3, 11, 30),
      resolvedAt: daysAgo(1, 15, 30),
      description: "Roleta u prostředního okna se nedá vytáhnout nahoru." },
    { id: 5, title: "Vypadává Wi-Fi připojení", room: "koridor", category: "IT a technika",
      status: "nove", priority: "vysoka", assignedTo: null, author: "Tomáš Kovář", date: daysAgo(4, 8, 40),
      supporters: 4,
      description: "Wi-Fi na chodbě se každých pár minut odpojí a znovu připojí." },
    { id: 6, title: "Kapající vodovodní kohoutek", room: "WC hlavní 1.patro", category: "Voda a sanita",
      status: "reseni", priority: "stredni", assignedTo: "Petr Novák", author: "Eva Malá", date: daysAgo(5, 13, 10),
      plannedDate: dayFromNow(1), supporters: 1,
      description: "Kohoutek u prostředního umyvadla neustále kape, i když je zavřený." },
    { id: 7, title: "Výměna prasklé zářivky", room: "INFO", category: "Elektro a osvětlení",
      status: "vyreseno", priority: "stredni", assignedTo: "Petr Novák", author: "Mgr. Jana Horáková",
      date: daysAgo(10, 7, 55), resolvedAt: daysAgo(9, 12, 0), confirmed: true,
      description: "Zářivka nad pracovním stolem je prasklá a bliká." },
    { id: 8, title: "Uvolněná klika u okna", room: "TV1", category: "Nábytek",
      status: "vyreseno", priority: "nizka", assignedTo: "Petr Novák", author: "Ondřej Bílý",
      date: daysAgo(17, 15, 20), resolvedAt: daysAgo(15, 10, 0), confirmed: true,
      description: "Kliku u okna u žebřin je potřeba dotáhnout, volně se protáčí." },
    { id: 9, title: "Nefunkční počítač č. 12", room: "304V", category: "IT a technika",
      status: "vyreseno", priority: "stredni", assignedTo: "Jan Dvořák", author: "Adam Krejčí",
      date: daysAgo(21, 10, 5), resolvedAt: daysAgo(20, 9, 0), confirmed: true,
      description: "Počítač se po zapnutí hned vypne." },
    { id: 10, title: "Ucpané umyvadlo", room: "WC hlavní 2. patro", category: "Voda a sanita",
      status: "vyreseno", priority: "vysoka", assignedTo: "Petr Novák", author: "Klára Veselá",
      date: daysAgo(24, 11, 40), resolvedAt: daysAgo(24, 14, 0), confirmed: true,
      description: "Voda z umyvadla vůbec neodtéká." },
    { id: 11, title: "Nesvítí světlo nad tabulí", room: "204V", category: "Elektro a osvětlení",
      status: "vyreseno", priority: "stredni", assignedTo: "Petr Novák", author: "Mgr. Pavel Šťastný",
      date: daysAgo(28, 8, 15), resolvedAt: daysAgo(26, 13, 0), confirmed: true,
      description: "Světlo nad tabulí nejde rozsvítit, ostatní fungují." },
    { id: 12, title: "Rozbitý reproduktor", room: "304V", category: "IT a technika",
      status: "zamitnuto", priority: "nizka", assignedTo: "Jan Dvořák", author: "Filip Dušek",
      date: daysAgo(30, 12, 0),
      description: "Z reproduktoru u tabule nejde zvuk." },
    { id: 13, title: "Chybí klíč od skříňky", room: "sekretariát", category: "Ostatní",
      status: "vyreseno", priority: "nizka", assignedTo: "Petr Novák", author: "Tereza Marková",
      date: daysAgo(35, 9, 30), resolvedAt: daysAgo(33, 11, 0), confirmed: true,
      description: "Ke skříňce s učebnicemi se ztratil klíč." },
    { id: 14, title: "Studený radiátor", room: "jídelna", category: "Ostatní",
      status: "vyreseno", priority: "vysoka", assignedTo: EXTERNAL, author: "Lukáš Procházka",
      date: daysAgo(40, 7, 45), resolvedAt: daysAgo(37, 15, 0), confirmed: true,
      description: "Radiátor u okna vůbec nehřeje." }
  ];

  /* ---------- Komentáře (ukázkové) ----------
     byAdmin = napsal správce, mine = napsal nahlašovatel */
  var BASE_COMMENTS = {
    2: [
      { author: "Školník", byAdmin: true, date: hoursAgo(4), text: "Prosím o upřesnění, který kabel nefunguje (zda ten u tabule, nebo u stolku učitele)." },
      { author: "Já", mine: true, date: hoursAgo(2), text: "Jedná se o ten hlavní kabel u učitelského stolu." }
    ],
    3: [
      { author: "Školník", byAdmin: true, date: daysAgo(1, 8, 30), text: "Náhradní díl je na cestě." }
    ],
    12: [
      { author: "Školník", byAdmin: true, date: daysAgo(29, 10, 0), text: "Reproduktor je v pořádku, byl jen vypnutý tlačítkem na zadní straně." }
    ]
  };

  /* ---------- Interní poznámky správců (nahlašovatel je nevidí) ---------- */
  var BASE_NOTES = {
    2: [ { author: "Jan Dvořák", date: hoursAgo(3), text: "Objednán nový HDMI kabel 10 m, dorazí do dvou dnů." } ],
    5: [ { author: "Jan Dvořák", date: daysAgo(2, 12, 0), text: "Nejspíš vadný access point u schodiště – zkusit restart, jinak výměna." } ]
  };

  /* ---------- Historie změn (ukázková) ---------- */
  var BASE_HISTORY = {
    2: [
      { text: "Přiřazeno: Jan Dvořák", date: daysAgo(1, 15, 0) },
      { text: "Stav změněn na „V řešení“", date: hoursAgo(2) },
      { text: "Plánovaný termín opravy: " + formatDay(dayFromNow(2)), date: hoursAgo(2) }
    ],
    3: [
      { text: "Přiřazeno: Petr Novák", date: daysAgo(2, 10, 30) },
      { text: "Stav změněn na „V řešení“", date: daysAgo(2, 10, 31) },
      { text: "Plánovaný termín opravy: " + formatDay(dayFromNow(-1)), date: daysAgo(2, 10, 32) }
    ]
  };

  /* ---------- Oznámení pro nahlašovatele (ukázková) ---------- */
  var USER_NOTIFICATIONS = [
    { id: 1, type: "progress", reportId: 2, unread: true, date: hoursAgo(2),
      text: 'Váš požadavek <strong>Projektor nekomunikuje s kabelem</strong> byl označen jako <strong>V řešení</strong>.' },
    { id: 2, type: "comment", reportId: 2, unread: true, date: hoursAgo(4),
      text: 'Školník přidal komentář k vašemu hlášení <strong>Projektor nekomunikuje s kabelem</strong>: <em>„Prosím o upřesnění, který kabel nefunguje.“</em>' },
    { id: 3, type: "resolved", reportId: 4, unread: true, date: daysAgo(1, 15, 30),
      text: 'Váš požadavek <strong>Zaseknutá roleta na okně</strong> byl vyřešen. Potvrďte prosím, že vše funguje.' },
    { id: 4, type: "comment", reportId: 3, unread: false, date: daysAgo(1, 8, 30),
      text: 'Školník přidal komentář k vašemu hlášení <strong>Rozbitá židle u počítačového stolu</strong>: <em>„Náhradní díl je na cestě.“</em>' },
    { id: 5, type: "planned", reportId: 3, unread: false, date: daysAgo(2, 10, 32),
      text: 'Oprava hlášení <strong>Rozbitá židle u počítačového stolu</strong> je naplánována na <strong>' + formatDay(dayFromNow(-1)) + '</strong>' }
  ];

  /* ---------- Oznámení pro správce (ukázková) ---------- */
  var ADMIN_NOTIFICATIONS = [
    { id: 101, type: "new", reportId: 1, unread: true, date: hoursAgo(3),
      text: 'Nové hlášení <strong>Nefunkční zásuvka u zadní lavice</strong> · 204V' },
    { id: 102, type: "comment", reportId: 2, unread: true, date: hoursAgo(2),
      text: 'Nový komentář u hlášení <strong>Projektor nekomunikuje s kabelem</strong>: <em>„Jedná se o ten hlavní kabel u učitelského stolu.“</em>' },
    { id: 103, type: "role", link: "uzivatelNastaveni.html#zadosti", unread: true, date: hoursAgo(20),
      text: '<strong>Martin Svoboda</strong> žádá o roli správce.' },
    { id: 104, type: "metoo", reportId: 5, unread: false, date: daysAgo(1, 9, 10),
      text: 'Stejný problém jako <strong>Vypadává Wi-Fi připojení</strong> hlásí už 5 lidí.' },
    { id: 105, type: "new", reportId: 5, unread: false, date: daysAgo(4, 8, 40),
      text: 'Nové hlášení <strong>Vypadává Wi-Fi připojení</strong> · koridor' }
  ];

  /* ---------- Žádosti o roli správce (ukázkové) ----------
     self = žádost přihlášeného uživatele */
  var BASE_ROLE_REQUESTS = [
    { id: 1, name: "Martin Svoboda", email: "svoboda@oavm.cz", position: "Správce",
      reason: "Od ledna přebírám správu počítačových učeben v budově B.",
      date: hoursAgo(20), status: "pending" },
    { id: 2, name: "Lucie Černá", email: "cerna@oavm.cz", position: "Správce",
      reason: "Jsem zástupkyně ředitele, chci mít přehled o opravách.",
      date: daysAgo(2, 9, 30), status: "pending" }
  ];

  /* ---------- Oznámení pro celou školu (banner na hlavní stránce) ---------- */
  var DEFAULT_ANNOUNCEMENT = {
    id: "default-1",
    title: "Mimořádná údržba sítě",
    text: "Dnes odpoledne proběhne odstávka Wi-Fi v budově A kvůli výměně prvků. Děkujeme za pochopení.",
    date: hoursAgo(5)
  };

  /* ---------- Práce s úložištěm ---------- */
  function read(key, fallback) {
    try {
      var v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) { return fallback; }
  }

  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }

  /* Zkrátí dlouhý text do náhledu v oznámení */
  function short(text) {
    text = String(text);
    return text.length > 80 ? text.slice(0, 77) + "…" : text;
  }

  /* Slova z textu bez diakritiky (pro hledání podobných hlášení) */
  function words(text) {
    return String(text || "").toLowerCase()
      .normalize("NFD").replace(/[̀-ͯ]/g, "")   /* odstraní háčky a čárky */
      .split(/[^a-z0-9]+/)
      .filter(function (w) { return w.length >= 4; });
  }

  function isOpen(r) { return r.status === "nove" || r.status === "reseni"; }

  /* 1 člověk, 3 lidé, 5 lidí */
  function people(n) {
    return n + (n === 1 ? " člověk" : n >= 2 && n <= 4 ? " lidé" : " lidí");
  }

  /* Uloží nové oznámení pro danou roli (simuluje, co by poslal server) */
  function pushNotif(role, n) {
    var all = read("fixlyNotifExtra", {});
    if (!all[role]) all[role] = [];
    n.id = Date.now() + Math.floor(Math.random() * 1000);
    n.date = new Date().toISOString();
    n.unread = true;
    all[role].unshift(n);
    write("fixlyNotifExtra", all);
  }

  function role() { return Fixly.data.isAdmin() ? "spravce" : "uzivatel"; }
  function readKey() { return Fixly.data.isAdmin() ? "fixlyAdminNotifRead" : "fixlyNotifRead"; }

  function saveEdit(id, patch) {
    var edits = read("fixlyReportEdits", {});
    edits[id] = Object.assign(edits[id] || {}, patch);
    return write("fixlyReportEdits", edits);
  }

  function addHistory(id, texts) {
    if (!texts.length) return;
    var hist = read("fixlyHistory", {});
    if (!hist[id]) hist[id] = [];
    var now = new Date().toISOString();
    texts.forEach(function (text) { hist[id].push({ text: text, date: now }); });
    write("fixlyHistory", hist);
  }

  function roleRequests() {
    return read("fixlyRoleRequests", null) || BASE_ROLE_REQUESTS.slice();
  }

  function titleTag(r) { return '<strong>' + esc(r.title) + '</strong>'; }

  /* Výchozí údaje přihlášeného uživatele (později z přihlášení) */
  var DEFAULT_USER = {
    name: "Natálie Táborská",
    email: "",
    phone: "",
    role: "uzivatel",       /* "uzivatel" nebo "spravce" – později pošle backend */
    loggedIn: false,
    photo: null,            /* vlastní profilovka jako data URL; jinak kroužek s iniciálami */
    notifyStatus: true,     /* upozornění na změnu stavu hlášení / nová hlášení (správce) */
    notifyComments: true,   /* upozornění na komentáře */
    notifyPush: false       /* upozornění v telefonu (PWA) */
  };

  /* =========================================================
     Veřejné rozhraní
     ========================================================= */
  Fixly.data = {
    statusLabel: STATUS,
    priorityLabel: PRIORITY,
    roleLabel: ROLE,
    formatDay: formatDay,
    isOpen: isOpen,
    people: people,
    today: function () { return ymd(new Date()); },

    isAdmin: function () {
      return this.user.role === "spravce";
    },

    /* Je jméno přihlášený uživatel? (pro „(vy)" u přiřazení) */
    isMe: function (name) {
      return !!name && name === this.user.name;
    },

    /* ---------- Hlášení ---------- */
    reports: function () {
      var edits = read("fixlyReportEdits", {});
      var meToo = read("fixlyMeToo", []);
      var userName = this.user.name;

      return BASE_REPORTS.concat(read("fixlyReports", [])).map(function (r) {
        var out = Object.assign({
          priority: "stredni", assignedTo: null, supporters: 0, plannedDate: null,
          resolvedAt: null, photo: null, mine: false
        }, r, edits[r.id] || {});
        if (!out.author) out.author = out.mine ? userName : "Neznámý uživatel";
        if (!out.photos) out.photos = out.photo ? [out.photo] : [];
        out.meToo = meToo.indexOf(out.id) !== -1;
        return out;
      }).filter(function (r) { return !r.withdrawn; });
    },

    byId: function (id) {
      id = Number(id);
      var all = this.reports();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },

    /* Po plánovaném termínu a pořád neopravené */
    isOverdue: function (r) {
      return isOpen(r) && !!r.plannedDate && r.plannedDate < ymd(new Date());
    },

    /* Uloží nové hlášení z formuláře */
    addReport: function (form) {
      var all = BASE_REPORTS.concat(read("fixlyReports", []));
      var id = all.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
      var report = {
        id: id,
        title: form.title,
        room: form.room,
        category: form.category,
        description: form.description || "",
        photos: form.photos || [],
        photo: (form.photos || [])[0] || null,
        status: "nove",
        priority: form.priority || "stredni",
        assignedTo: null,
        mine: true,
        date: new Date().toISOString()
      };
      var extra = read("fixlyReports", []);
      extra.push(report);
      if (!write("fixlyReports", extra)) return null;   /* plná paměť (např. velká fotka) */

      pushNotif("spravce", { type: "new", reportId: id,
        text: 'Nové hlášení ' + titleTag(report) + ' · ' + esc(report.room) });
      return report;
    },

    /* Nahlašovatel upraví své hlášení (jen dokud je „Nové") */
    editOwnReport: function (id, form) {
      var r = this.byId(id);
      if (!r || !r.mine || r.status !== "nove") return false;
      var ok = saveEdit(id, {
        title: form.title, room: form.room, category: form.category,
        priority: form.priority || r.priority,
        description: form.description || "",
        photos: form.photos || [], photo: (form.photos || [])[0] || null
      });
      if (ok) addHistory(id, ["Nahlašovatel upravil hlášení"]);
      return ok;
    },

    /* Nahlašovatel hlášení stáhne (jen dokud je „Nové") */
    withdrawReport: function (id) {
      var r = this.byId(id);
      if (!r || !r.mine || r.status !== "nove") return false;
      saveEdit(id, { withdrawn: true });
      pushNotif("spravce", { type: "withdraw",
        text: 'Hlášení ' + titleTag(r) + ' (' + esc(r.room) + ') nahlašovatel stáhl.' });
      return true;
    },

    /* Správce mění stav / prioritu / přiřazení / termín.
       Zapíše se do historie a nahlašovatel dostane oznámení. */
    updateReport: function (id, patch) {
      var r = this.byId(id);
      if (!r) return null;

      var entries = [];
      var notify = null;
      var save = {};

      if (patch.status && patch.status !== r.status) {
        save.status = patch.status;
        save.reopened = false;
        entries.push("Stav změněn na „" + STATUS[patch.status] + "“");

        if (patch.status === "vyreseno") {
          save.resolvedAt = new Date().toISOString();
          save.confirmed = null;
          notify = { type: "resolved", text: "Váš požadavek " + titleTag(r) + " byl vyřešen. Potvrďte prosím, že vše funguje." };
        } else {
          save.resolvedAt = null;
          notify = patch.status === "zamitnuto"
            ? { type: "rejected", text: "Váš požadavek " + titleTag(r) + " byl zamítnut." }
            : { type: "progress", text: "Váš požadavek " + titleTag(r) + " byl označen jako <strong>" + STATUS[patch.status] + "</strong>." };
        }
      }

      if (patch.priority && patch.priority !== r.priority) {
        save.priority = patch.priority;
        entries.push("Priorita: " + PRIORITY[patch.priority]);
      }

      if ("assignedTo" in patch && patch.assignedTo !== r.assignedTo) {
        save.assignedTo = patch.assignedTo;
        entries.push(patch.assignedTo ? "Přiřazeno: " + patch.assignedTo : "Přiřazení zrušeno");
      }

      if ("plannedDate" in patch && patch.plannedDate !== r.plannedDate) {
        save.plannedDate = patch.plannedDate;
        entries.push(patch.plannedDate ? "Plánovaný termín opravy: " + formatDay(patch.plannedDate) : "Plánovaný termín zrušen");
        if (patch.plannedDate && !notify) {
          notify = { type: "planned", text: "Oprava hlášení " + titleTag(r) + " je naplánována na <strong>" + formatDay(patch.plannedDate) + "</strong>" };
        } else if (patch.plannedDate && notify.type === "progress") {
          notify.text += " Plánovaná oprava: <strong>" + formatDay(patch.plannedDate) + "</strong>";
        }
      }

      if (entries.length === 0) return r;

      saveEdit(id, save);
      addHistory(id, entries);

      if (notify && (r.mine || r.meToo)) {
        notify.reportId = r.id;
        pushNotif("uzivatel", notify);
      }
      return this.byId(id);
    },

    /* Nahlašovatel potvrdí opravu (ok = true), nebo řekne, že závada trvá */
    confirmRepair: function (id, ok, text) {
      var r = this.byId(id);
      if (!r || r.status !== "vyreseno") return null;

      if (ok) {
        saveEdit(id, { confirmed: true });
        addHistory(id, ["Nahlašovatel potvrdil, že je opraveno"]);
        pushNotif("spravce", { type: "confirm", reportId: id,
          text: "Nahlašovatel potvrdil opravu: " + titleTag(r) + " 👍" });
      } else {
        saveEdit(id, { status: "reseni", confirmed: false, reopened: true, resolvedAt: null });
        addHistory(id, ["Nahlašovatel uvedl, že závada trvá – hlášení znovu otevřeno"]);
        if (text) this.addComment(id, text, true);
        pushNotif("spravce", { type: "reopen", reportId: id,
          text: "Závada " + titleTag(r) + " podle nahlašovatele trvá – hlášení bylo znovu otevřeno." +
                (text ? ' <em>„' + esc(short(text)) + '“</em>' : "") });
      }
      return this.byId(id);
    },

    /* ---------- „Mám to taky" ---------- */

    /* Otevřená hlášení, která se podobají tomu, co uživatel právě vyplňuje */
    findSimilar: function (room, title, category, exceptId) {
      var titleWords = words(title);
      return this.reports().filter(function (r) {
        return isOpen(r) && r.id !== exceptId && !r.mine && !r.mergedInto;
      }).map(function (r) {
        var overlap = words(r.title + " " + r.description).filter(function (w) {
          return titleWords.indexOf(w) !== -1;
        }).length;
        var score = (room && r.room === room ? 3 : 0) + (category && r.category === category ? 1 : 0) + overlap * 2;
        return { report: r, score: score, sameRoom: room && r.room === room };
      }).filter(function (x) {
        return x.sameRoom || x.score >= 4;
      }).sort(function (a, b) { return b.score - a.score; })
        .slice(0, 3)
        .map(function (x) { return x.report; });
    },

    addMeToo: function (id) {
      var r = this.byId(id);
      if (!r || r.meToo || r.mine) return false;
      var list = read("fixlyMeToo", []);
      list.push(r.id);
      write("fixlyMeToo", list);
      saveEdit(id, { supporters: (r.supporters || 0) + 1 });
      addHistory(id, ["Další uživatel má stejný problém"]);
      pushNotif("spravce", { type: "metoo", reportId: id,
        text: "Stejný problém jako " + titleTag(r) + " hlásí už " + people(r.supporters + 2) + "." });
      return true;
    },

    removeMeToo: function (id) {
      var r = this.byId(id);
      if (!r || !r.meToo) return false;
      write("fixlyMeToo", read("fixlyMeToo", []).filter(function (x) { return x !== r.id; }));
      saveEdit(id, { supporters: Math.max(0, (r.supporters || 0) - 1) });
      return true;
    },

    /* ---------- Sloučení duplicit (správce) ---------- */
    merge: function (sourceId, targetId) {
      var src = this.byId(sourceId);
      var dst = this.byId(targetId);
      if (!src || !dst || src.id === dst.id) return false;

      saveEdit(src.id, { status: "slouceno", mergedInto: dst.id });
      saveEdit(dst.id, { supporters: (dst.supporters || 0) + (src.supporters || 0) + 1 });
      addHistory(src.id, ["Sloučeno s hlášením #" + dst.id + " (" + dst.title + ")"]);
      addHistory(dst.id, ["Připojeno duplicitní hlášení #" + src.id + " od " + src.author]);

      if (src.mine) {
        var list = read("fixlyMeToo", []);
        if (list.indexOf(dst.id) === -1) { list.push(dst.id); write("fixlyMeToo", list); }
        pushNotif("uzivatel", { type: "merged", reportId: dst.id,
          text: "Vaše hlášení " + titleTag(src) + " bylo sloučeno s " + titleTag(dst) + ". Stav můžete sledovat tam." });
      }
      return true;
    },

    mergedFrom: function (id) {
      id = Number(id);
      return this.reports().filter(function (r) { return r.mergedInto === id; });
    },

    /* ---------- Historie ---------- */
    history: function (id) {
      var r = this.byId(id);
      if (!r) return [];
      var list = [{ text: "Nahlášeno uživatelem " + r.author, date: r.date }];

      if (BASE_HISTORY[id]) {
        list = list.concat(BASE_HISTORY[id]);
      } else if (r.id <= BASE_REPORTS.length) {
        /* Ukázková hlášení bez ručně napsané historie – doplníme z údajů */
        var base = BASE_REPORTS[r.id - 1];
        if (base.assignedTo) list.push({ text: "Přiřazeno: " + base.assignedTo, date: new Date(new Date(base.date).getTime() + 3600000).toISOString() });
        if (base.resolvedAt) list.push({ text: "Stav změněn na „Vyřešené“", date: base.resolvedAt });
        if (base.status === "zamitnuto") list.push({ text: "Stav změněn na „Zamítnuté“", date: new Date(new Date(base.date).getTime() + 86400000).toISOString() });
        if (base.confirmed) list.push({ text: "Nahlašovatel potvrdil, že je opraveno", date: base.resolvedAt });
      }

      return list.concat(read("fixlyHistory", {})[id] || []);
    },

    /* Text „Dnes v 10:15" apod. */
    when: function (item) {
      return item.when || formatWhen(item.date);
    },

    /* ---------- Čísla ---------- */

    /* Hlavní stránka nahlašovatele */
    stats: function () {
      var mine = this.reports().filter(function (r) { return r.mine; });
      return {
        total: mine.length,
        active: mine.filter(isOpen).length
      };
    },

    /* Hlavní stránka správce */
    adminStats: function () {
      var me = this.user.name;
      var self = this;
      var all = this.reports();
      function count(fn) { return all.filter(fn).length; }
      return {
        nove: count(function (r) { return r.status === "nove"; }),
        reseni: count(function (r) { return r.status === "reseni"; }),
        vyreseno: count(function (r) { return r.status === "vyreseno"; }),
        urgent: count(function (r) { return r.priority === "vysoka" && isOpen(r); }),
        mine: count(function (r) { return r.assignedTo === me && isOpen(r); }),
        overdue: count(function (r) { return self.isOverdue(r); })
      };
    },

    /* Podrobné statistiky pro stránku Statistiky */
    statistics: function () {
      var self = this;
      var all = this.reports().filter(function (r) { return r.status !== "slouceno"; });
      var monthAgo = Date.now() - 30 * 86400000;

      var resolved = all.filter(function (r) { return r.status === "vyreseno" && r.resolvedAt; });
      var hours = resolved.map(function (r) { return (new Date(r.resolvedAt) - new Date(r.date)) / 3600000; });
      var avgHours = hours.length ? hours.reduce(function (a, b) { return a + b; }, 0) / hours.length : 0;

      function groupBy(key) {
        var map = {};
        all.forEach(function (r) {
          if (!map[r[key]]) map[r[key]] = { name: r[key], count: 0, open: 0 };
          map[r[key]].count++;
          if (isOpen(r)) map[r[key]].open++;
        });
        return Object.keys(map).map(function (k) { return map[k]; })
          .sort(function (a, b) { return b.count - a.count || a.name.localeCompare(b.name, "cs"); });
      }

      var byStatus = {};
      ["nove", "reseni", "vyreseno", "zamitnuto"].forEach(function (s) {
        byStatus[s] = all.filter(function (r) { return r.status === s; }).length;
      });

      return {
        total: all.length,
        open: all.filter(isOpen).length,
        resolved30: resolved.filter(function (r) { return new Date(r.resolvedAt) >= monthAgo; }).length,
        avgHours: avgHours,
        resolvedTotal: resolved.length,   /* 0 = průměr a míra potvrzení zatím nejdou spočítat */
        overdue: all.filter(function (r) { return self.isOverdue(r); }).length,
        confirmedRate: resolved.length ? resolved.filter(function (r) { return r.confirmed; }).length / resolved.length : 0,
        byCategory: groupBy("category"),
        byRoom: groupBy("room").slice(0, 5),
        byStatus: byStatus
      };
    },

    /* ---------- Komentáře ---------- */
    comments: function (reportId) {
      var saved = read("fixlyComments", {})[reportId] || [];
      var r = this.byId(reportId);
      /* Komentáře nahlašovatele podepíšeme jeho jménem (vidí je i správce) */
      return (BASE_COMMENTS[reportId] || []).concat(saved).map(function (c) {
        return c.mine && r ? Object.assign({}, c, { author: r.author }) : c;
      });
    },

    /* silent = neposílat oznámení (posílá ho už volající funkce) */
    addComment: function (reportId, text, silent) {
      var admin = this.isAdmin();
      var r = this.byId(reportId);

      var all = read("fixlyComments", {});
      if (!all[reportId]) all[reportId] = [];
      all[reportId].push(admin
        ? { author: "Školník", byAdmin: true, text: text, date: new Date().toISOString() }
        : { author: "Já", mine: true, text: text, date: new Date().toISOString() });
      write("fixlyComments", all);

      if (!r || silent) return;
      var quote = ': <em>„' + esc(short(text)) + '“</em>';

      if (admin && r.mine) {
        pushNotif("uzivatel", { type: "comment", reportId: r.id,
          text: "Školník přidal komentář k vašemu hlášení " + titleTag(r) + quote });
      } else if (!admin) {
        pushNotif("spravce", { type: "comment", reportId: r.id,
          text: "Nový komentář od " + esc(this.user.name) + " u hlášení " + titleTag(r) + quote });
      }
    },

    /* ---------- Interní poznámky (jen pro správce) ---------- */
    notes: function (reportId) {
      return (BASE_NOTES[reportId] || []).concat(read("fixlyNotes", {})[reportId] || []);
    },

    addNote: function (reportId, text) {
      var all = read("fixlyNotes", {});
      if (!all[reportId]) all[reportId] = [];
      all[reportId].push({ author: this.user.name, text: text, date: new Date().toISOString() });
      return write("fixlyNotes", all);
    },

    /* ---------- Místnosti a kategorie ---------- */
    rooms: function () {
      return this.roomList().map(function (r) { return r.label; });
    },

    roomList: function () {
      var list = read("fixlyRoomList", null) || BASE_ROOM_LIST.map(function (r) { return Object.assign({}, r); });
      return roomLabels(list);
    },

    saveRooms: function (list) {
      return write("fixlyRoomList", list.map(function (r) {
        return { name: r.name, building: r.building || "", floor: r.floor || "" };
      }));
    },

    categoryList: function () {
      return read("fixlyCategories", null) || BASE_CATEGORIES.map(function (c) { return Object.assign({}, c); });
    },

    saveCategories: function (list) {
      return write("fixlyCategories", list);
    },

    addRoom: function (name, building, floor) {
      var rooms = this.roomList();
      rooms.push({ name: name, building: building || "", floor: building ? (floor || "") : "" });
      rooms.sort(function (a, b) { return a.name.localeCompare(b.name, "cs", { numeric: true }); });
      return this.saveRooms(rooms);
    },

    removeRoom: function (label) {
      return this.saveRooms(this.roomList().filter(function (r) { return r.label !== label; }));
    },

    /* „Ostatní" necháme vždy na konci */
    addCategory: function (name, hint) {
      var cats = this.categoryList();
      var otherIdx = cats.findIndex(function (c) { return c.name.toLowerCase() === "ostatní"; });
      var item = { name: name, hint: hint || "" };
      if (otherIdx === -1) cats.push(item); else cats.splice(otherIdx, 0, item);
      return this.saveCategories(cats);
    },

    removeCategory: function (name) {
      return this.saveCategories(this.categoryList().filter(function (c) { return c.name !== name; }));
    },

    /* Názvy kategorií pro filtry (z nastavení i z existujících hlášení) */
    categories: function () {
      var names = this.categoryList().map(function (c) { return c.name; });
      this.reports().forEach(function (r) {
        if (names.indexOf(r.category) === -1) names.push(r.category);
      });
      return names.sort(function (a, b) { return a.localeCompare(b, "cs"); });
    },

    /* ---------- Správci ---------- */
    admins: function () {
      return read("fixlyAdmins", null) || BASE_ADMINS.slice();
    },

    removeAdmin: function (id) {
      return write("fixlyAdmins", this.admins().filter(function (a) { return a.id !== id; }));
    },

    /* Kontakty na správce (Nastavení → Kontakty a pomoc) */
    contacts: function () {
      return this.admins().map(function (a) {
        return { name: a.name, position: a.position || "Správce", email: a.email || "", phone: a.phone || "" };
      });
    },

    /* Komu jde hlášení přiřadit */
    assignees: function () {
      var names = this.admins().map(function (a) { return a.name; });
      if (this.isAdmin() && names.indexOf(this.user.name) === -1) names.unshift(this.user.name);
      names.push(EXTERNAL);
      return names;
    },

    /* ---------- Oznámení pro celou školu ---------- */
    announcement: function () {
      return read("fixlyAnnouncement", DEFAULT_ANNOUNCEMENT);
    },

    saveAnnouncement: function (title, text) {
      return write("fixlyAnnouncement", {
        id: "a" + Date.now(), title: title, text: text, date: new Date().toISOString()
      });
    },

    removeAnnouncement: function () {
      return write("fixlyAnnouncement", null);
    },

    /* ---------- Žádosti o roli správce ---------- */
    roleRequests: function () {
      return roleRequests();
    },

    /* Poslední žádost přihlášeného uživatele (nebo null) */
    myRoleRequest: function () {
      var mine = roleRequests().filter(function (r) { return r.self; });
      return mine.length ? mine[mine.length - 1] : null;
    },

    requestRole: function (position, reason) {
      var list = roleRequests();
      var user = this.user;
      var id = list.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
      list.push({
        id: id, self: true, name: user.name, email: user.email || "",
        position: position, reason: reason,
        date: new Date().toISOString(), status: "pending"
      });
      write("fixlyRoleRequests", list);

      pushNotif("spravce", { type: "role", link: "uzivatelNastaveni.html#zadosti",
        text: '<strong>' + esc(user.name) + '</strong> žádá o roli správce.' });
    },

    cancelRoleRequest: function () {
      write("fixlyRoleRequests", roleRequests().filter(function (r) {
        return !(r.self && r.status === "pending");
      }));
    },

    /* Správce žádost schválí ("approved") nebo zamítne ("rejected").
       Schválený člověk se přidá mezi správce. */
    decideRoleRequest: function (id, status) {
      var list = roleRequests();
      var approved = null;
      list.forEach(function (r) {
        if (r.id === id) { r.status = status; if (status === "approved") approved = r; }
      });
      write("fixlyRoleRequests", list);

      if (approved && !approved.self) {
        var admins = this.admins();
        admins.push({ id: "r" + approved.id, name: approved.name, email: approved.email, position: approved.position });
        write("fixlyAdmins", admins);
      }
    },

    /* ---------- Uživatel ---------- */

    /* Uložení změn profilu; vrací false, když se nepodařilo uložit (např. plná paměť) */
    saveUser: function (patch) {
      var stored = read("fixlyUser", {});
      Object.assign(stored, patch);
      return write("fixlyUser", stored);
    },

    /* Změna hesla – v ukázkovém režimu se heslo nikde neukládá */
    changePassword: function () {
      return true;
    },

    logout: function () {
      this.saveUser({ loggedIn: false });
      try { sessionStorage.removeItem("fixlyNavIdx"); } catch (e) {}
    },

    /* Smaže všechna ukázková data a nastavení (pro vývoj) */
    reset: function () {
      ["fixlyReports", "fixlyComments", "fixlyNotifRead", "fixlyAdminNotifRead", "fixlyNotifExtra",
       "fixlyNotifDeleted", "fixlyPushed", "fixlyUser", "fixlyNoticeClosed", "fixlyReportEdits",
       "fixlyHistory", "fixlyAnnouncement", "fixlyRoleRequests", "fixlyNotes", "fixlyMeToo",
       "fixlyAdmins", "fixlyRooms", "fixlyCategories"].forEach(function (k) {
        try { localStorage.removeItem(k); } catch (e) {}
      });
    },

    /* ---------- Oznámení v aplikaci ---------- */

    /* Oznámení podle role a jejich stav přečtení (respektuje nastavení upozornění) */
    notifications: function () {
      var admin = this.isAdmin();
      var r = role();
      var readIds = read(readKey(), []);
      var deleted = read("fixlyNotifDeleted", {})[r] || [];
      var user = this.user;
      var extra = read("fixlyNotifExtra", {})[r] || [];
      var base = admin ? ADMIN_NOTIFICATIONS : USER_NOTIFICATIONS;

      return extra.concat(base).filter(function (n) {
        if (deleted.indexOf(n.id) !== -1) return false;
        if (n.type === "role") return true;
        return n.type === "comment" ? user.notifyComments : user.notifyStatus;
      }).map(function (n) {
        return Object.assign({}, n, {
          unread: n.unread && readIds.indexOf(n.id) === -1,
          time: formatWhen(n.date)
        });
      });
    },

    unreadCount: function () {
      return this.notifications().filter(function (n) { return n.unread; }).length;
    },

    markRead: function (id) {
      var readIds = read(readKey(), []);
      if (readIds.indexOf(id) === -1) readIds.push(id);
      write(readKey(), readIds);
      if (Fixly.refreshNav) Fixly.refreshNav();
    },

    markAllRead: function () {
      var readIds = read(readKey(), []);
      this.notifications().forEach(function (n) { if (readIds.indexOf(n.id) === -1) readIds.push(n.id); });
      write(readKey(), readIds);
      if (Fixly.refreshNav) Fixly.refreshNav();
    },

    deleteNotification: function (id) {
      var all = read("fixlyNotifDeleted", {});
      var r = role();
      if (!all[r]) all[r] = [];
      if (all[r].indexOf(id) === -1) all[r].push(id);
      write("fixlyNotifDeleted", all);
      if (Fixly.refreshNav) Fixly.refreshNav();
    },

    deleteAllNotifications: function () {
      var all = read("fixlyNotifDeleted", {});
      var r = role();
      all[r] = (all[r] || []).concat(this.notifications().map(function (n) { return n.id; }));
      write("fixlyNotifDeleted", all);
      if (Fixly.refreshNav) Fixly.refreshNav();
    },

    /* Nepřečtená oznámení, která se ještě neukázala jako upozornění v telefonu */
    unpushed: function () {
      var pushed = read("fixlyPushed", []);
      return this.notifications().filter(function (n) { return n.unread && pushed.indexOf(n.id) === -1; });
    },

    markPushed: function (ids) {
      write("fixlyPushed", read("fixlyPushed", []).concat(ids));
    }
  };

  /* Fixly.data.user vždy vrací aktuální údaje (výchozí + uložené změny) */
  Object.defineProperty(Fixly.data, "user", {
    enumerable: true,
    configurable: true,   /* js/server.js ho přepíše na údaje ze serveru */
    get: function () {
      var u = Object.assign({}, DEFAULT_USER, read("fixlyUser", {}));
      if (!ROLE[u.role]) u.role = "uzivatel";
      return u;
    }
  });

  /* Hlídá, aby stránku otevřel jen ten, komu patří; jinak ho pošle na jeho úvodní stránku.
     POZOR: tohle je jen pohodlí pro uživatele – skutečnou kontrolu oprávnění dělá backend. */
  Fixly.requireRole = function (role) {
    var actual = Fixly.data.user.role;
    if (actual !== role) {
      window.location.replace((Fixly.pagesByRole[actual] || Fixly.pagesByRole.uzivatel).home);
      return false;
    }
    return true;
  };

  /* Sada stránek podle role a kontrola role stránky.
     Stránka jen pro jednu roli to má napsané v <html data-role="...">,
     např. <html lang="cs" data-role="spravce">. */
  Fixly.start = function () {
    Fixly.pages = Fixly.pagesByRole[Fixly.data.user.role] || Fixly.pagesByRole.uzivatel;
    var pageRole = document.documentElement.getAttribute("data-role");
    if (pageRole && !Fixly.requireRole(pageRole)) return;   /* stránka se přesměruje, nic nevykreslovat */
    Fixly.setReady();
  };

  /* Ukázkový režim: data jsou hned k dispozici.
     S backendem stránku spustí js/server.js, až dorazí data ze serveru. */
  if (!Fixly.config.apiUrl) Fixly.start();
})();
