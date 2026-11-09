/* =========================================================
   Fixly – ukázková data (zatím místo databáze)
   Všechny stránky čerpají odsud, takže si vždy odpovídají:
   seznam, detail, čísla na hlavní stránce i oznámení.

   Až bude hotový backend, nahradíš funkce níže voláním API.
   ========================================================= */
(function () {
  "use strict";

  var Fixly = window.Fixly = window.Fixly || {};

  var STATUS = { nove: "Nové", reseni: "V řešení", vyreseno: "Vyřešené" };

  /* ---------- Závady ---------- */
  var BASE_REPORTS = [
    { id: 1, title: "Nefunkční zásuvka u zadní lavice", room: "Učebna 204", category: "Elektro a osvětlení",
      status: "nove", mine: true, date: "2026-10-31T10:15:00", when: "Dnes v 10:15",
      description: "Zásuvka u zadní lavice nedává proud. Zkoušeli jsme dvě různá zařízení a ani jedno se nenabíjelo." },
    { id: 2, title: "Projektor nekomunikuje s kabelem", room: "Učebna 302", category: "IT a technika",
      status: "reseni", mine: true, date: "2026-10-30T14:20:00", when: "Včera v 14:20",
      description: "Při připojení notebooku k projektoru přes HDMI kabel naskakuje hláška „No signal“. Zkoušeli jsme i jiný kabel, ale problém přetrvává." },
    { id: 3, title: "Rozbitá židle u počítačového stolu", room: "Učebna 114", category: "Nábytek",
      status: "reseni", mine: true, date: "2026-10-29T09:00:00", when: "Před 2 dny",
      description: "Židle se při sezení naklání na stranu a opěradlo je uvolněné." },
    { id: 4, title: "Zaseknutá roleta na okně", room: "Učebna 302", category: "Nábytek",
      status: "vyreseno", mine: true, date: "2026-10-28T11:30:00", when: "Před 3 dny",
      description: "Roleta u prostředního okna se nedá vytáhnout nahoru." },
    { id: 5, title: "Vypadává Wi-Fi připojení", room: "Chodba 2. patro", category: "IT a technika",
      status: "nove", mine: false, date: "2026-10-27T08:40:00", when: "27. 10.",
      description: "Wi-Fi na chodbě se každých pár minut odpojí a znovu připojí." },
    { id: 6, title: "Kapající vodovodní kohoutek", room: "Chlapecké WC (1. patro)", category: "Voda a sanita",
      status: "reseni", mine: false, date: "2026-10-26T13:10:00", when: "26. 10.",
      description: "Kohoutek u prostředního umyvadla neustále kape, i když je zavřený." },
    { id: 7, title: "Výměna prasklé zářivky", room: "Kabinet IT", category: "Elektro a osvětlení",
      status: "vyreseno", mine: false, date: "2026-10-21T07:55:00", when: "21. 10.",
      description: "Zářivka nad pracovním stolem je prasklá a bliká." },
    { id: 8, title: "Uvolněná kličká u okna", room: "Tělocvična", category: "Nábytek",
      status: "vyreseno", mine: false, date: "2026-10-14T15:20:00", when: "14. 10.",
      description: "Kliku u okna u žebřin je potřeba dotáhnout, volně se protáčí." }
  ];

  /* ---------- Komentáře (ukázkové) ---------- */
  var BASE_COMMENTS = {
    2: [
      { author: "Školník", when: "Před 4 hodinami", text: "Prosím o upřesnění, který kabel nefunguje (zda ten u tabule, nebo u stolku učitele)." },
      { author: "Já", mine: true, when: "Před 2 hodinami", text: "Jedná se o ten hlavní kabel u učitelského stolu." }
    ],
    3: [
      { author: "Školník", when: "Před 2 dny", text: "Náhradní díl je na cestě." }
    ]
  };

  /* ---------- Oznámení (ukázková) ---------- */
  var NOTIFICATIONS = [
    { id: 1, type: "progress", reportId: 2, unread: true, time: "Před 2 hodinami",
      text: 'Tvůj požadavek <strong>Projektor nekomunikuje s kabelem</strong> byl označen jako <strong>V řešení</strong>.' },
    { id: 2, type: "comment", reportId: 2, unread: true, time: "Před 4 hodinami",
      text: 'Školník přidal komentář k tvému hlášení <strong>Projektor nekomunikuje s kabelem</strong>: <em>„Prosím o upřesnění, který kabel nefunguje.“</em>' },
    { id: 3, type: "resolved", reportId: 4, unread: true, time: "Včera v 15:30",
      text: 'Tvůj požadavek <strong>Zaseknutá roleta na okně</strong> byl vyřešen! 🎉' },
    { id: 4, type: "comment", reportId: 3, unread: false, time: "Před 2 dny",
      text: 'Školník přidal komentář k tvému hlášení <strong>Rozbitá židle u počítačového stolu</strong>: <em>„Náhradní díl je na cestě.“</em>' },
    { id: 5, type: "resolved", reportId: 7, unread: false, time: "21. 10.",
      text: 'Tvůj požadavek <strong>Výměna prasklé zářivky</strong> byl vyřešen! 🎉' }
  ];

  /* ---------- Pomocné funkce ---------- */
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

  function pad(n) { return n < 10 ? "0" + n : String(n); }

  function formatWhen(iso) {
    var d = new Date(iso);
    var now = new Date();
    var diff = now - d;
    if (diff < 60 * 1000) return "Právě teď";

    var time = pad(d.getHours()) + ":" + pad(d.getMinutes());
    var sameDay = d.toDateString() === now.toDateString();
    var yesterday = new Date(now.getTime() - 86400000).toDateString() === d.toDateString();

    if (sameDay) return "Dnes v " + time;
    if (yesterday) return "Včera v " + time;
    return d.getDate() + ". " + (d.getMonth() + 1) + ".";
  }

  /* Výchozí údaje přihlášeného uživatele (později z přihlášení) */
  var DEFAULT_USER = {
    name: "Natálie Táborská",
    email: "",
    phone: "",
    photo: null,            /* vlastní profilovka jako data URL; jinak profile_pic.jpg */
    notifyStatus: true,     /* upozornění na změnu stavu hlášení */
    notifyComments: true    /* upozornění na komentáře */
  };

  /* ---------- Veřejné rozhraní ---------- */
  Fixly.data = {
    statusLabel: STATUS,

    reports: function () {
      return BASE_REPORTS.concat(read("fixlyReports", []));
    },

    byId: function (id) {
      id = Number(id);
      var all = this.reports();
      for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
      return null;
    },

    /* Uloží nové hlášení z formuláře */
    addReport: function (form) {
      var all = this.reports();
      var id = all.reduce(function (m, r) { return Math.max(m, r.id); }, 0) + 1;
      var report = {
        id: id,
        title: form.title,
        room: form.room,
        category: form.category,
        description: form.description || "",
        status: "nove",
        mine: true,
        date: new Date().toISOString()
      };
      var extra = read("fixlyReports", []);
      extra.push(report);
      write("fixlyReports", extra);
      return report;
    },

    /* Text „Dnes v 10:15" apod. */
    when: function (item) {
      return item.when || formatWhen(item.date);
    },

    /* Čísla na hlavní stránce */
    stats: function () {
      var mine = this.reports().filter(function (r) { return r.mine; });
      return {
        total: mine.length,
        active: mine.filter(function (r) { return r.status === "reseni"; }).length
      };
    },

    /* Komentáře k hlášení */
    comments: function (reportId) {
      var saved = read("fixlyComments", {})[reportId] || [];
      return (BASE_COMMENTS[reportId] || []).concat(saved);
    },

    addComment: function (reportId, text) {
      var all = read("fixlyComments", {});
      if (!all[reportId]) all[reportId] = [];
      all[reportId].push({ author: "Já", mine: true, text: text, date: new Date().toISOString() });
      write("fixlyComments", all);
    },

    /* Uložení změn profilu; vrací false, když se nepodařilo uložit (např. plná paměť) */
    saveUser: function (patch) {
      var stored = read("fixlyUser", {});
      Object.assign(stored, patch);
      return write("fixlyUser", stored);
    },

    /* Smaže všechna ukázková data a nastavení (pro vývoj) */
    reset: function () {
      ["fixlyReports", "fixlyComments", "fixlyNotifRead", "fixlyUser", "fixlyNoticeClosed"].forEach(function (k) {
        try { localStorage.removeItem(k); } catch (e) {}
      });
    },

    /* Oznámení a jejich stav přečtení (respektuje nastavení upozornění) */
    notifications: function () {
      var readIds = read("fixlyNotifRead", []);
      var user = this.user;
      return NOTIFICATIONS.filter(function (n) {
        return n.type === "comment" ? user.notifyComments : user.notifyStatus;
      }).map(function (n) {
        return Object.assign({}, n, { unread: n.unread && readIds.indexOf(n.id) === -1 });
      });
    },

    unreadCount: function () {
      return this.notifications().filter(function (n) { return n.unread; }).length;
    },

    markRead: function (id) {
      var readIds = read("fixlyNotifRead", []);
      if (readIds.indexOf(id) === -1) readIds.push(id);
      write("fixlyNotifRead", readIds);
      if (Fixly.refreshNav) Fixly.refreshNav();
    },

    markAllRead: function () {
      write("fixlyNotifRead", NOTIFICATIONS.map(function (n) { return n.id; }));
      if (Fixly.refreshNav) Fixly.refreshNav();
    }
  };

  /* Fixly.data.user vždy vrací aktuální údaje (výchozí + uložené změny) */
  Object.defineProperty(Fixly.data, "user", {
    enumerable: true,
    get: function () { return Object.assign({}, DEFAULT_USER, read("fixlyUser", {})); }
  });
})();