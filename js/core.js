/* =========================================================
   Fixly – sdílený skript
   - tmavý / světlý režim (pamatuje si volbu na všech stránkách)
   - spodní navigace s animovaným kroužkem (jediné místo, kde se spravuje)
   - adresa backendu, přihlašovací token a volání API (Fixly.api)
   - Fixly.ready: stránky počkají, až budou data načtená
   Načítá se v <head> každé stránky (před js/data.js a js/server.js).
   ========================================================= */
(function () {
  "use strict";

  var root = document.documentElement;
  var Fixly = window.Fixly = window.Fixly || {};

  /* Kořen webu (složka s index.html) – odvodí se z adresy tohoto skriptu,
     takže funguje z index.html i ze stránek ve složce pages/. */
  var me = document.currentScript && document.currentScript.src;
  Fixly.root = me ? me.replace(/js\/core\.js(\?.*)?$/, "") : "";

  /* Manifest (aplikace na ploše telefonu) jen na webu (http/https).
     Ze souboru (dvojklik na index.html) ho prohlížeč načíst nesmí
     a v konzoli by na každé stránce byla chyba. */
  if (/^https?:$/.test(location.protocol)) {
    var manifest = document.createElement("link");
    manifest.rel = "manifest";
    manifest.href = Fixly.root + "manifest.webmanifest";
    document.head.appendChild(manifest);
  }

  /* ---------- Nastavení ---------- */
  Fixly.config = {
    loginUrl: "prihlasovaciObrazovka.html",  /* kam vede „Odhlásit se" */
    apiUrl: apiUrl(),                        /* adresa backendu, null = ukázkový režim */
    emailDomain: "oavm.cz"                   /* registrovat se jde jen školním e-mailem (stejné jako SKOLNI_DOMENA v backendu) */
  };

  /* Je to školní e-mail? (např. novak12345@oavm.cz) */
  Fixly.isSchoolEmail = function (email) {
    var d = Fixly.config.emailDomain;
    return !d || String(email).toLowerCase().slice(-(d.length + 1)) === "@" + d;
  };

  /* Kde běží backend:
     - stránka otevřená přes Live Server (localhost / 127.0.0.1) → backend na tomtéž počítači, port 5000
     - stránka otevřená přímo ze souboru (file://) nebo jinde → ukázkový režim s daty v prohlížeči
     Až bude backend na internetu, doplňte jeho adresu do PRODUCTION_API.
     Ruční přepnutí (např. v konzoli prohlížeče):
       localStorage.setItem("fixlyApi", "demo")  → vždy ukázkový režim
       localStorage.removeItem("fixlyApi")        → zpět automaticky
     Tlačítko „Ukázková data" (když backend neběží) přepne jen do zavření karty. */
  function apiUrl() {
    var PRODUCTION_API = "https://api.getfixly.site/api";   /* backend na Vercelu */
    var forced = null;
    try { forced = sessionStorage.getItem("fixlyApi") || localStorage.getItem("fixlyApi"); } catch (e) {}
    if (forced === "demo") return null;
    if (forced) return forced;
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return "http://localhost:5000/api";
    if (/(^|\.)getfixly\.site$/.test(location.hostname)) return PRODUCTION_API;
    return null;
  }

  /* ---------- Přihlašovací token (JWT ze serveru) ---------- */
  Fixly.token = {
    get: function () { try { return localStorage.getItem("fixlyToken"); } catch (e) { return null; } },
    set: function (t) { try { localStorage.setItem("fixlyToken", t); } catch (e) {} },
    clear: function () { try { localStorage.removeItem("fixlyToken"); } catch (e) {} }
  };

  /* ---------- Volání backendu ----------
     Fixly.api("/reports", { method: "POST", body: {...} }) vrátí Promise s odpovědí (JSON).
     Při chybě je v error.message česká hláška ze serveru a v error.status kód
     (0 = server neodpovídá). */
  Fixly.api = function (path, opts) {
    opts = opts || {};
    var headers = { "Accept": "application/json" };
    var token = Fixly.token.get();
    if (token) headers.Authorization = "Bearer " + token;

    /* cache: "no-store" – vždy čerstvá data ze serveru (i po tlačítku Zpět) */
    var init = { method: opts.method || "GET", headers: headers, cache: "no-store" };
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    /* Malé požadavky (např. „přečteno") se dokončí i když uživatel mezitím odejde ze stránky */
    if (opts.keepalive && (!init.body || init.body.length < 60000)) init.keepalive = true;

    return fetch(Fixly.config.apiUrl + path, init).then(function (res) {
      return res.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) {}
        if (!res.ok) {
          var err = new Error((body && body.error) || "Chyba serveru (" + res.status + ").");
          err.status = res.status;
          throw err;
        }
        return body;
      });
    }, function () {
      var err = new Error("Nepodařilo se spojit se serverem.");
      err.status = 0;
      throw err;
    });
  };

  /* ---------- Hotovo, data jsou načtená ----------
     Skripty stránek se zabalí do Fixly.ready(function () { ... }).
     V ukázkovém režimu se spustí hned, s backendem až po načtení dat ze serveru. */
  var readyQueue = [];
  var isReady = false;

  Fixly.ready = function (fn) {
    if (isReady) fn(); else readyQueue.push(fn);
  };

  Fixly.setReady = function () {
    if (isReady) return;
    isReady = true;
    readyQueue.splice(0).forEach(function (fn) { fn(); });
    Fixly.loader.hide();
  };

  /* ---------- Preloader – kostra stránky (šedé bloky a řádky) ----------
     Ukáže se, když data ze serveru ještě nejsou (při načtení z mezipaměti
     se vůbec nevolá). Prázdná stránka pod ní se mezitím schová, ať nebliká.
     Schová se ve Fixly.setReady. */
  function skeletonCard(avatar, lines) {
    var html = '<div class="sk-card">';
    if (avatar) {
      html += '<div class="sk-row"><div class="sk sk-circle"></div>' +
              '<div class="sk-col"><div class="sk sk-line w40"></div><div class="sk sk-line w70"></div></div></div>';
    }
    for (var i = 0; i < lines; i++) html += '<div class="sk sk-line ' + (i % 2 ? "w80" : "w95") + '"></div>';
    return html + '</div>';
  }

  Fixly.loader = {
    show: function () {
      if (isReady) return;
      root.classList.add("fixly-loading");
      function add() {
        if (isReady || document.getElementById("fixlyLoader")) return;
        var el = document.createElement("div");
        el.id = "fixlyLoader";
        el.className = "page-loader";
        el.setAttribute("role", "status");
        el.setAttribute("aria-label", "Načítání");
        el.innerHTML =
          '<div class="sk-page" aria-hidden="true">' +
            '<div class="sk-row sk-head"><div class="sk sk-circle"></div>' +
              '<div class="sk-col"><div class="sk sk-line w30"></div><div class="sk sk-line w50 thick"></div></div></div>' +
            '<div class="sk-card"><div class="sk sk-line w95"></div><div class="sk sk-line w80"></div></div>' +
            skeletonCard(true, 2) +
            skeletonCard(true, 2) +
            skeletonCard(true, 1) +
          '</div>';
        document.body.appendChild(el);
      }
      if (document.body) add(); else document.addEventListener("DOMContentLoaded", add);
    },
    hide: function () {
      root.classList.remove("fixly-loading");
      var el = document.getElementById("fixlyLoader");
      if (!el) return;
      el.classList.add("hide");
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
    }
  };

  /* Živé aktualizace: stránka tu zaregistruje funkci, která ji překreslí,
     když ze serveru přijdou nová data (viz js/server.js). Stránka bez ní
     se při změně jen tiše obnoví. */
  Fixly.refreshHooks = [];
  Fixly.onRefresh = function (fn) { Fixly.refreshHooks.push(fn); };

  /* Výsledek akce – funguje s obyčejnou hodnotou (ukázkový režim) i s Promise (backend).
     Když se akce nepovede, ukáže hlášku a done se nezavolá. */
  Fixly.after = function (result, done, failed) {
    return Promise.resolve(result).then(done, function (err) {
      Fixly.toast((err && err.message) || "Něco se nepovedlo. Zkuste to prosím znovu.", "ti-alert-triangle");
      if (failed) failed(err);
    });
  };

  /* Server neodpovídá (nebo vrátil chybu) – nabídne zkusit znovu.
     Na vlastním počítači navíc nabídne přepnutí na ukázková data. */
  Fixly.serverDown = function (message) {
    Fixly.loader.hide();
    if (document.getElementById("fixlyServerDown")) return;
    var local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

    function show() {
      var box = document.createElement("div");
      box.id = "fixlyServerDown";
      box.className = "server-down";
      box.setAttribute("role", "alert");
      box.innerHTML =
        '<i class="ti ti-plug-connected-x" aria-hidden="true"></i>' +
        '<div class="server-down-title">' + (message ? "Něco se pokazilo" : "Server neodpovídá") + '</div>' +
        '<p>' + Fixly.esc(message || "Nepodařilo se spojit se serverem. Zkontrolujte připojení a zkuste to znovu.") + '</p>' +
        (local && !message ? '<p class="server-down-hint">Běží backend? Ve složce backend spusťte <code>npm run dev</code>.</p>' : "") +
        '<div class="server-down-actions">' +
          (local ? '<button type="button" class="btn-outline" data-demo>Ukázková data</button>' : "") +
          '<button type="button" class="btn-main" data-retry>Zkusit znovu</button>' +
        '</div>';
      box.querySelector("[data-retry]").addEventListener("click", function () { location.reload(); });
      var demo = box.querySelector("[data-demo]");
      if (demo) demo.addEventListener("click", switchToDemo);
      document.body.appendChild(box);
    }
    if (document.body) show(); else document.addEventListener("DOMContentLoaded", show);
  };

  function switchToDemo() {
    try { sessionStorage.setItem("fixlyApi", "demo"); } catch (e) {}
    location.reload();
  }

  /* Přihlášení / registrace na vlastním počítači, když backend neběží:
     zeptá se, jestli pokračovat s ukázkovými daty. Vrací true, když přepnul. */
  Fixly.offerDemo = function () {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return false;
    if (!confirm("Backend neběží (ve složce backend spusťte npm run dev).\n\nPokračovat s ukázkovými daty?")) return false;
    switchToDemo();
    return true;
  };

  /* Po přihlášení / registraci přes backend: uloží token a základní údaje.
     Vrací roli pro web ("spravce" / "uzivatel"). */
  Fixly.saveSession = function (token, user) {
    Fixly.token.set(token);
    var role = user.role === "janitor" || user.role === "admin" ? "spravce" : "uzivatel";
    try {
      var stored = JSON.parse(localStorage.getItem("fixlyUser") || "{}");
      stored.name = user.jmeno;
      stored.email = user.email;
      stored.role = role;
      stored.loggedIn = true;
      localStorage.setItem("fixlyUser", JSON.stringify(stored));
    } catch (e) {}
    return role;
  };

  /* Názvy stránek na jednom místě – když něco přejmenuješ, změň to jen tady.
     Každá role má svou sadu stránek; Nastavení a formulář nahlášení jsou společné. */
  Fixly.pagesByRole = {
    uzivatel: {
      home: "uzivatelHlavni.html",
      list: "uzivatelSeznam.html",
      report: "uzivatelNahlasitPoruchu.html",
      detail: "uzivatelDetailPoruchy.html",
      notifications: "uzivatelOznameni.html",
      settings: "uzivatelNastaveni.html"
    },
    spravce: {
      home: "spravceHlavni.html",
      list: "spravceSeznam.html",
      report: "uzivatelNahlasitPoruchu.html",
      detail: "spravceDetailPoruchy.html",
      notifications: "spravceOznameni.html",
      settings: "uzivatelNastaveni.html"
    }
  };

  /* Výchozí sada; js/data.js ji hned přepne podle role přihlášeného uživatele */
  Fixly.pages = Fixly.pagesByRole.uzivatel;

  /* Ochrana proti vložení HTML do textu (komentáře, názvy závad…) */
  Fixly.esc = function (text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  /* ---------- Krátká hláška dole (toast) ---------- */
  var toastTimer = null;
  Fixly.toast = function (text, icon) {
    var el = document.getElementById("fixlyToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "fixlyToast";
      el.className = "toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      document.body.appendChild(el);
    }
    el.innerHTML = '<i class="ti ' + (icon || "ti-circle-check") + '" aria-hidden="true"></i><span></span>';
    el.querySelector("span").textContent = text;
    void el.offsetWidth;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  };

  /* ---------- Spodní vysouvací panel (sheet) ----------
     Fixly.sheet("idOverlaye") vrátí { open, close }. Zavírá se křížkem
     (.sheet-close), kliknutím mimo panel a klávesou Esc. */
  Fixly.sheet = function (id) {
    var overlay = document.getElementById(id);
    function open() {
      overlay.classList.add("open");
      document.body.style.overflow = "hidden";   /* stránka pod panelem se neposouvá */
      var first = overlay.querySelector("input:not([type=hidden]), textarea, select");
      if (first) setTimeout(function () { first.focus(); }, 300);
    }
    function close() {
      overlay.classList.remove("open");
      document.body.style.overflow = "";
    }

    overlay.addEventListener("click", function (e) { if (e.target === overlay) close(); });
    overlay.querySelectorAll(".sheet-close").forEach(function (b) { b.addEventListener("click", close); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    return { open: open, close: close };
  };

  /* ---------- Filtr podle budovy a patra (seznamy hlášení) ----------
     Fixly.placeFilter(element, onChange) vykreslí volbu budovy a patra
     a vrátí { matches(report), active() }. Nabízí jen budovy, které už
     mají zařazené místnosti. */
  /* Škola → budova: OA má tři budovy, VOŠ je sama budovou */
  Fixly.SCHOOLS = [
    { name: "OA", buildings: ["Školka", "Hlavní budova", "Pavilon"] },
    { name: "VOŠ", buildings: ["VOŠ"] },
    { name: "Ostatní", buildings: ["Ostatní"] }   /* např. koridor mezi budovami, bez pater */
  ];
  Fixly.BUILDINGS = ["Školka", "Hlavní budova", "Pavilon", "VOŠ", "Ostatní"];
  Fixly.schoolOf = function (building) {
    for (var i = 0; i < Fixly.SCHOOLS.length; i++) {
      if (Fixly.SCHOOLS[i].buildings.indexOf(building) !== -1) return Fixly.SCHOOLS[i].name;
    }
    return "";
  };
  /* Patra, která správa místností nabízí i bez místností */
  Fixly.BUILDING_FLOORS = {
    "Školka": ["1. patro", "2. patro", "3. patro"],
    "Hlavní budova": ["1. patro", "2. patro", "3. patro"],
    "Pavilon": ["1. patro", "2. patro", "3. patro"],
    "VOŠ": ["1. patro", "2. patro", "3. patro", "4. patro"]
  };

  /* Místnost i s umístěním: „4.D (OA, Pavilon, 3. patro)" */
  Fixly.roomText = function (report) {
    var data = Fixly.data;
    var name = report.room || "";
    var building = report.building || "";
    var floor = report.floor || "";
    if (!building) {
      var rooms = data.roomList ? data.roomList() : [];
      for (var i = 0; i < rooms.length; i++) {
        if (rooms[i].label === name) { building = rooms[i].building; floor = rooms[i].floor; name = rooms[i].name; break; }
      }
    }
    if (!building) return name;
    var school = Fixly.schoolOf(building);
    var parts = [];
    if (school && school !== building) parts.push(school);
    parts.push(building);
    if (floor) parts.push(floor);
    return name + " (" + parts.join(", ") + ")";
  };

  Fixly.placeFilter = function (el, onChange) {
    var data = Fixly.data;
    var rooms = data.roomList ? data.roomList() : [];
    var byLabel = {};
    rooms.forEach(function (r) { byLabel[r.label] = r; });

    function hasRooms(b) { return rooms.some(function (r) { return r.building === b; }); }
    /* nabízí jen školy a budovy, které už mají zařazené místnosti */
    var schools = Fixly.SCHOOLS.map(function (s) {
      return { name: s.name, buildings: s.buildings.filter(hasRooms) };
    }).filter(function (s) { return s.buildings.length; });

    var state = { school: "", building: "", floor: "" };

    function place(r) {
      if (r.building !== undefined && r.building !== "") return { building: r.building, floor: r.floor || "" };
      var m = byLabel[r.room];
      return m ? { building: m.building, floor: m.floor } : { building: "", floor: "" };
    }

    function floorsOf(b) {
      var f = [];
      rooms.forEach(function (r) { if (r.building === b && r.floor && f.indexOf(r.floor) === -1) f.push(r.floor); });
      return f.sort(function (x, y) { return x.localeCompare(y, "cs", { numeric: true }); });
    }

    function chip(kind, value, label, on) {
      return '<button type="button" class="filter-chip place-chip' + (on ? " active" : "") + '" data-' + kind + '="' +
        Fixly.esc(value) + '" aria-pressed="' + on + '">' + Fixly.esc(label) + '</button>';
    }

    function row(title, html) {
      return '<div class="place-label">' + title + '</div><div class="place-chips">' + html + '</div>';
    }

    function render() {
      if (!schools.length) { el.innerHTML = ""; el.hidden = true; return; }
      el.hidden = false;
      var html = row("Škola", chip("school", "", "Všechno", !state.school) +
        schools.map(function (s) { return chip("school", s.name, s.name, state.school === s.name); }).join(""));
      var sch = schools.filter(function (s) { return s.name === state.school; })[0];
      if (sch && sch.buildings.length > 1) {
        html += row("Budova " + Fixly.esc(state.school), chip("building", "", "Všechny", !state.building) +
          sch.buildings.map(function (b) { return chip("building", b, b, state.building === b); }).join(""));
      }
      var floors = state.building ? floorsOf(state.building) : [];
      if (floors.length) {
        html += row("Patro", chip("floor", "", "Všechna", !state.floor) +
          floors.map(function (f) { return chip("floor", f, f, state.floor === f); }).join(""));
      }
      el.innerHTML = html;
    }

    el.addEventListener("click", function (e) {
      var btn = e.target.closest(".place-chip");
      if (!btn) return;
      if (btn.hasAttribute("data-school")) {
        state.school = btn.getAttribute("data-school");
        var sch = schools.filter(function (s) { return s.name === state.school; })[0];
        state.building = sch && sch.buildings.length === 1 ? sch.buildings[0] : "";
        state.floor = "";
      } else if (btn.hasAttribute("data-building")) {
        state.building = btn.getAttribute("data-building");
        state.floor = "";
      } else {
        state.floor = btn.getAttribute("data-floor");
      }
      render();
      if (onChange) onChange();
    });

    render();
    return {
      matches: function (r) {
        if (!state.school) return true;
        var p = place(r);
        if (state.building) return p.building === state.building && (!state.floor || p.floor === state.floor);
        return Fixly.schoolOf(p.building) === state.school;
      },
      active: function () { return !!state.school; }
    };
  };

  /* ---------- Filtr podle priority (seznamy hlášení) ----------
     Vykreslí štítky Všechny / Vysoká / Střední / Nízká do el. */
  Fixly.priorityFilter = function (el, onChange) {
    var OPTIONS = [["", "Všechny"], ["vysoka", "Vysoká"], ["stredni", "Střední"], ["nizka", "Nízká"]];
    var current = "";

    function render() {
      el.innerHTML = '<div class="place-label">Priorita</div><div class="place-chips">' +
        OPTIONS.map(function (o) {
          var on = o[0] === current;
          return '<button type="button" class="filter-chip priority-chip' + (on ? " active" : "") +
            '" data-priority="' + o[0] + '" aria-pressed="' + on + '">' + o[1] + '</button>';
        }).join("") + '</div>';
    }

    el.addEventListener("click", function (e) {
      var btn = e.target.closest(".priority-chip");
      if (!btn) return;
      current = btn.getAttribute("data-priority");
      render();
      if (onChange) onChange();
    });

    render();
    return {
      matches: function (r) { return !current || (r.priority || "stredni") === current; },
      active: function () { return !!current; }
    };
  };

  /* ---------- Textové pole, které roste s textem ---------- */
  Fixly.autosize = function (textarea) {
    function fit() {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + "px";
    }
    textarea.addEventListener("input", fit);
    fit();
    return fit;
  };

  /* ---------- Zmenšení fotky před uložením ----------
     Fotka z mobilu má klidně 5 MB – zmenšíme ji, ať se vejde do úložiště
     (a později ať se rychle posílá na server). Vrací data URL (JPEG). */
  Fixly.compressImage = function (file, maxSize, done) {
    if (!file || !/^image\//.test(file.type)) { done(null, "type"); return; }
    var reader = new FileReader();
    reader.onerror = function () { done(null, "read"); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { done(null, "read"); };
      img.onload = function () {
        var scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        var canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        done(canvas.toDataURL("image/jpeg", 0.75));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  /* ---------- Fotka přes celou obrazovku ----------
     Fixly.lightbox(src) – jedna fotka
     Fixly.lightbox(seznamFotek, index, náhled) – víc fotek, listuje se šipkami / klávesami / švihnutím.
     náhled(i) vrátí <img> malé fotky na stránce: fotka se z něj plynule zvětší
     a při zavření se do něj zase vrátí. */
  var lb = { list: [], index: 0, origin: null, box: null, img: null, busy: false };
  var LB_EASE = "cubic-bezier(.2, .8, .2, 1)";

  function lbReduced() {
    return !Element.prototype.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* Náhled, ze kterého fotka „vyletí“ (jen když je na stránce vidět) */
  function lbThumb(i) {
    var el = lb.origin ? lb.origin(i) : null;
    if (!el || !el.isConnected) return null;
    var r = el.getBoundingClientRect();
    return r.width && r.height ? el : null;
  }

  /* Klíčový snímek „fotka leží přesně na náhledu“: zmenšit, posunout a oříznout
     na tvar náhledu (náhled je čtverec, velká fotka celá) */
  function lbFrame(thumb) {
    var from = thumb.getBoundingClientRect();
    var to = lb.img.getBoundingClientRect();
    var s = Math.max(from.width / to.width, from.height / to.height);
    var dx = from.left + from.width / 2 - (to.left + to.width / 2);
    var dy = from.top + from.height / 2 - (to.top + to.height / 2);
    var ix = Math.max(0, (to.width - from.width / s) / 2);
    var iy = Math.max(0, (to.height - from.height / s) / 2);
    return {
      transform: "translate(" + dx + "px, " + dy + "px) scale(" + s + ")",
      clipPath: "inset(" + iy + "px " + ix + "px round " + (12 / s) + "px)"
    };
  }

  var LB_FULL = { transform: "none", clipPath: "inset(0px 0px round 8px)" };

  function lbShow(i, dir) {
    var n = lb.list.length;
    lb.index = (i + n) % n;
    lb.img.src = lb.list[lb.index];
    lb.box.querySelector(".lightbox-count").textContent = n > 1 ? (lb.index + 1) + " / " + n : "";
    lb.box.querySelector(".prev").hidden = n < 2;
    lb.box.querySelector(".next").hidden = n < 2;
    /* Při listování nová fotka přijede ze strany */
    if (dir && !lbReduced()) {
      lb.img.animate([
        { opacity: 0, transform: "translateX(" + (dir * 40) + "px) scale(.97)" },
        { opacity: 1, transform: "none" }
      ], { duration: 240, easing: LB_EASE });
    }
  }

  function lbClose() {
    var box = lb.box;
    if (!box.classList.contains("open") || lb.busy) return;
    var thumb = lbReduced() ? null : lbThumb(lb.index);
    box.classList.add("closing");   /* pozadí a tlačítka zmizí */

    function done() {
      box.classList.remove("open", "closing");
      if (thumb) thumb.style.visibility = "";
      lb.busy = false;
    }
    lb.busy = true;

    if (thumb) {
      thumb.style.visibility = "hidden";   /* fotka se „vrací“ na své místo */
      lb.img.animate([LB_FULL, lbFrame(thumb)], { duration: 280, easing: LB_EASE, fill: "forwards" })
        .onfinish = function () { done(); lb.img.getAnimations().forEach(function (a) { a.cancel(); }); };
    } else if (!lbReduced()) {
      lb.img.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(.94)" }],
        { duration: 200, easing: "ease-in", fill: "forwards" })
        .onfinish = function () { done(); lb.img.getAnimations().forEach(function (a) { a.cancel(); }); };
    } else {
      done();
    }
  }

  function lbBuild() {
    var box = document.createElement("div");
    box.id = "fixlyLightbox";
    box.className = "lightbox";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Fotka závady");
    box.innerHTML = '<img alt="Fotka závady">' +
      '<button type="button" class="lightbox-nav prev" aria-label="Předchozí fotka"><i class="ti ti-chevron-left" aria-hidden="true"></i></button>' +
      '<button type="button" class="lightbox-nav next" aria-label="Další fotka"><i class="ti ti-chevron-right" aria-hidden="true"></i></button>' +
      '<div class="lightbox-count" aria-live="polite"></div>' +
      '<button type="button" class="lightbox-close" aria-label="Zavřít"><i class="ti ti-x" aria-hidden="true"></i></button>';
    lb.box = box;
    lb.img = box.querySelector("img");

    box.addEventListener("click", lbClose);
    box.querySelector(".prev").addEventListener("click", function (e) { e.stopPropagation(); lbShow(lb.index - 1, -1); });
    box.querySelector(".next").addEventListener("click", function (e) { e.stopPropagation(); lbShow(lb.index + 1, 1); });
    lb.img.addEventListener("click", function (e) { if (lb.list.length > 1) e.stopPropagation(); });
    document.addEventListener("keydown", function (e) {
      if (!box.classList.contains("open")) return;
      if (e.key === "Escape") lbClose();
      else if (e.key === "ArrowLeft" && lb.list.length > 1) lbShow(lb.index - 1, -1);
      else if (e.key === "ArrowRight" && lb.list.length > 1) lbShow(lb.index + 1, 1);
    });

    /* Švihnutí prstem do strany */
    var startX = null;
    box.addEventListener("touchstart", function (e) { startX = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50 && lb.list.length > 1) lbShow(lb.index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    });

    document.body.appendChild(box);
  }

  Fixly.lightbox = function (src, index, origin) {
    if (!lb.box) lbBuild();
    var box = lb.box;
    lb.list = Array.isArray(src) ? src : [src];
    lb.origin = typeof origin === "function" ? origin : null;
    lb.busy = false;
    box.classList.remove("closing");
    lb.img.getAnimations && lb.img.getAnimations().forEach(function (a) { a.cancel(); });
    lbShow(index || 0);
    box.classList.add("open");
    box.querySelector(".lightbox-close").focus({ preventScroll: true });

    if (lbReduced()) return;
    var thumb = lbThumb(lb.index);
    var img = lb.img;

    /* Až je fotka připravená (známe její velikost), vyletí z náhledu */
    img.style.opacity = "0";
    var go = function () {
      img.style.opacity = "";
      if (!box.classList.contains("open")) return;
      if (thumb) {
        thumb.style.visibility = "hidden";
        img.animate([lbFrame(thumb), LB_FULL], { duration: 320, easing: LB_EASE })
          .onfinish = function () { thumb.style.visibility = ""; };
      } else {
        img.animate([{ opacity: 0, transform: "scale(.92)" }, { opacity: 1, transform: "none" }],
          { duration: 240, easing: LB_EASE });
      }
    };
    (img.decode ? img.decode() : Promise.resolve()).then(go, go);
  };

  /* Fotky v detailu hlášení: první velká, ostatní jako náhledy pod ní */
  Fixly.renderPhotos = function (box, photos) {
    photos = photos || [];
    var esc = Fixly.esc;
    var btn = function (src, i) {
      return '<button type="button" class="report-photo" data-photo="' + i + '" aria-label="Zobrazit fotku ' + (i + 1) +
             ' přes celou obrazovku"><img src="' + esc(src) + '" alt="Fotka závady ' + (i + 1) + '"></button>';
    };
    box.innerHTML = photos.length
      ? btn(photos[0], 0) +
        (photos.length > 1 ? '<div class="report-photos-more">' + photos.slice(1).map(function (s, i) { return btn(s, i + 1); }).join("") + '</div>' : "")
      : "";
    box.onclick = function (e) {
      var b = e.target.closest("[data-photo]");
      if (b) Fixly.lightbox(photos, Number(b.getAttribute("data-photo")), function (i) {
        return box.querySelector('[data-photo="' + i + '"] img');
      });
    };
  };

  /* ---------- Avatar s iniciálami ----------
     Když uživatel nemá vlastní fotku, ukáže se kroužek s iniciálami (např. „NT"). */
  Fixly.initials = function (name) {
    var parts = String(name || "").trim().split(/\s+/).filter(function (p) { return !/\.$/.test(p); });
    if (!parts.length || !parts[0]) return "?";
    var first = parts[0].charAt(0);
    var last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : "";
    return (first + last).toUpperCase();
  };

  Fixly.avatarUrl = function (user) {
    if (user && user.photo) return user.photo;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
      '<rect width="100" height="100" fill="#4F6D7A"/>' +
      '<text x="50" y="50" dy="0.35em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" ' +
      'font-size="40" font-weight="700" fill="#fffdfa">' + Fixly.esc(Fixly.initials(user && user.name)) + '</text></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  };

  Fixly.renderAvatars = function () {
    if (!Fixly.data) return;
    var url = Fixly.avatarUrl(Fixly.data.user);
    document.querySelectorAll("img[data-avatar]").forEach(function (img) { img.src = url; });
  };

  /* ---------- Tmavý / světlý režim ---------- */
  function readTheme() {
    var t = null;
    try { t = localStorage.getItem("fixlyTheme"); } catch (e) {}
    if (t !== "dark" && t !== "light") {
      t = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    }
    return t;
  }

  function paint(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#1d1f23" : "#f1ebe0");
  }

  paint(readTheme());   /* hned na začátku, ať stránka nebliká */

  Fixly.theme = {
    get: function () { return root.getAttribute("data-theme"); },
    set: function (theme) {
      paint(theme);
      try { localStorage.setItem("fixlyTheme", theme); } catch (e) {}
    },
    toggle: function () {
      var next = this.get() === "dark" ? "light" : "dark";
      this.set(next);
      return next;
    }
  };

  /* ---------- Spodní navigace ---------- */
  var navApi = null;

  function buildNav() {
    var nav = document.getElementById("nav");
    if (!nav) return;

    var P = Fixly.pages;
    var isAdmin = Fixly.data && Fixly.data.isAdmin();
    var defs = [
      ["home", P.home, "ti-home", "Domů"],
      ["list", P.list, isAdmin ? "ti-clipboard-list" : "ti-layout-list", isAdmin ? "Hlášení" : "Seznam"],
      ["notifications", P.notifications, "ti-bell", "Oznámení"],
      ["settings", P.settings, "ti-settings", "Nastavení"]
    ];
    /* Správce: místnosti a kategorie */
    if (isAdmin) defs.splice(2, 0, ["catalog", "spravceKatalog.html", "ti-building", "Místnosti a kategorie"]);

    var html = '<svg class="bg-svg" aria-hidden="true"><path id="navPath"></path></svg>' +
               '<div class="nav-bubble" id="navBubble" aria-hidden="true"></div>';

    defs.forEach(function (d) {
      html += '<a class="nav-item" data-key="' + d[0] + '" href="' + d[1] + '" aria-label="' + d[3] + '">' +
              '<i class="ti ' + d[2] + '" aria-hidden="true"></i>' +
              (d[0] === "notifications" ? '<span class="badge"></span>' : "") +
              '</a>';
    });

    nav.setAttribute("aria-label", "Hlavní navigace");
    nav.innerHTML = html;

    var path = document.getElementById("navPath");
    var bubble = document.getElementById("navBubble");
    var items = Array.prototype.slice.call(nav.querySelectorAll(".nav-item"));

    var H = 76, R = 20, HW = 64, D = 60, PAD = HW + R;
    var MOVE_MS = 380;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    var activeKey = nav.getAttribute("data-active") || "home";
    var current = 0;
    defs.forEach(function (d, i) { if (d[0] === activeKey) current = i; });
    var initial = current;

    var W = 0, cx = 0, rangeY = 50, rangeC = 60;

    function centers() {
      var step = (W - 2 * PAD) / (items.length - 1);
      return items.map(function (_, i) { return PAD + i * step; });
    }

    function pathFor(x) {
      return "M" + R + " 0 H" + (x - HW) +
        " C" + (x - HW + 24) + " 0 " + (x - 34) + " " + D + " " + x + " " + D +
        " C" + (x + 34) + " " + D + " " + (x + HW - 24) + " 0 " + (x + HW) + " 0" +
        " H" + (W - R) + " A" + R + " " + R + " 0 0 1 " + W + " " + R +
        " V" + (H - R) + " A" + R + " " + R + " 0 0 1 " + (W - R) + " " + H +
        " H" + R + " A" + R + " " + R + " 0 0 1 0 " + (H - R) +
        " V" + R + " A" + R + " " + R + " 0 0 1 " + R + " 0 Z";
    }

    function smooth(t) { t = Math.min(Math.max(t, 0), 1); return t * t * (3 - 2 * t); }
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

    /* Vykreslí vlnku, kroužek i ikony pro danou polohu kroužku */
    function draw(x) {
      cx = x;
      path.setAttribute("d", pathFor(x));
      bubble.style.transform = "translateX(" + x + "px)";
      var c = centers();
      items.forEach(function (a, i) {
        var d = Math.abs(x - c[i]);
        a.style.setProperty("--r", (1 - smooth(d / rangeY)).toFixed(3));
        a.style.setProperty("--g", (1 - smooth(d / rangeC)).toFixed(3));
      });
    }

    function layout() {
      W = nav.clientWidth;
      nav.querySelector("svg.bg-svg").setAttribute("viewBox", "0 0 " + W + " " + H);
      var step = (W - 2 * PAD) / (items.length - 1);
      rangeY = Math.min(56, step * 0.8);
      rangeC = Math.min(step * 0.98, rangeY * 1.3);
      var c = centers();
      items.forEach(function (a, i) { a.style.left = c[i] + "px"; });
      draw(c[current]);
    }

    function setAria(idx) {
      items.forEach(function (a, i) {
        if (i === idx) a.setAttribute("aria-current", "page");
        else a.removeAttribute("aria-current");
      });
    }

    function moveTo(idx, from, done) {
      var target = centers()[idx];
      var start = from === undefined ? cx : from;
      var dur = reduceMotion ? 0 : MOVE_MS;
      var t0 = performance.now();

      function step(now) {
        var p = dur === 0 ? 1 : Math.min((now - t0) / dur, 1);
        draw(start + (target - start) * ease(p));
        if (p < 1) {
          requestAnimationFrame(step);
        } else {
          setAria(idx);
          if (done) done();
        }
      }
      requestAnimationFrame(step);
    }

    function remember(i) {
      try { sessionStorage.setItem("fixlyNavIdx", String(i)); } catch (e) {}
    }

    /* Start: pokud uživatel přišel z jiné záložky, kroužek dojede odtud */
    layout();
    setAria(current);

    var prev = current;
    try {
      var saved = parseInt(sessionStorage.getItem("fixlyNavIdx"), 10);
      if (!isNaN(saved) && saved >= 0 && saved < items.length) prev = saved;
    } catch (e) {}

    if (prev !== current) {
      var prevX = centers()[prev];
      draw(prevX);
      moveTo(current, prevX);   /* kroužek dojede z místa, odkud uživatel přišel */
    }
    remember(current);

    /* Kliknutí: na stránku se přejde HNED (bez čekání na animaci).
       Kroužek se k nové ikoně rozjede už na nové stránce – viz výše. */
    items.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        if (i === current) e.preventDefault();
      });
    });

    /* Návrat tlačítkem Zpět (stránka se vrátí z paměti prohlížeče) */
    window.addEventListener("pageshow", function (e) {
      if (!e.persisted) return;
      current = initial;
      remember(current);
      setAria(current);
      draw(centers()[current]);
    });

    window.addEventListener("resize", layout);

    navApi = { items: items };
  }

  /* ---------- Boční menu pro počítač ----------
     Na širokých obrazovkách (od 1024 px) nahradí spodní lištu – vzhled je v desktop.css.
     Na mobilu je schované, takže tam se nic nemění. */
  function buildSideNav() {
    var nav = document.getElementById("nav");
    if (!nav || document.querySelector(".side-nav")) return;

    var P = Fixly.pages;
    var isAdmin = Fixly.data && Fixly.data.isAdmin();
    var user = Fixly.data ? Fixly.data.user : { name: "" };

    var defs = [
      ["home", P.home, "ti-home", "Domů"],
      ["list", P.list, isAdmin ? "ti-clipboard-list" : "ti-layout-list", isAdmin ? "Všechna hlášení" : "Přehled hlášení"]
    ];
    if (isAdmin) defs.push(["stats", "spravceStatistiky.html", "ti-chart-bar", "Statistiky"]);
    if (isAdmin) defs.push(["catalog", "spravceKatalog.html", "ti-building", "Místnosti a kategorie"]);
    defs.push(["notifications", P.notifications, "ti-bell", "Oznámení"]);
    defs.push(["settings", P.settings, "ti-settings", "Nastavení"]);

    /* Aktivní položka: podle názvu souboru, jinak podle data-active spodní lišty
       (např. detail hlášení patří pod „Přehled hlášení") */
    var file = location.pathname.split("/").pop();
    var activeKey = nav.getAttribute("data-active") || "home";
    defs.forEach(function (d) { if (d[1] === file) activeKey = d[0]; });
    if (file === P.report) activeKey = "report";

    var html =
      '<a class="side-logo" href="' + P.home + '" aria-label="Fixly – domů">fixly' +
        '<span class="side-logo-dot" aria-hidden="true"><i class="ti ti-check"></i></span></a>' +
      '<a class="side-report" href="' + P.report + '"' + (activeKey === "report" ? ' aria-current="page"' : "") + '>' +
        '<i class="ti ti-plus" aria-hidden="true"></i>Nahlásit poruchu</a>' +
      '<div class="side-links">';

    defs.forEach(function (d) {
      html += '<a class="side-link" data-key="' + d[0] + '" href="' + d[1] + '"' +
              (d[0] === activeKey ? ' aria-current="page"' : "") + '>' +
              '<i class="ti ' + d[2] + '" aria-hidden="true"></i><span>' + d[3] + '</span>' +
              (d[0] === "notifications" ? '<span class="side-count" aria-hidden="true"></span>' : "") +
              '</a>';
    });

    html += '</div>' +
      '<a class="side-user" href="' + P.settings + '" aria-label="Můj profil a nastavení">' +
        '<img src="' + Fixly.avatarUrl(user) + '" alt="" data-avatar>' +
        '<span class="side-user-info">' +
          '<span class="side-user-name">' + Fixly.esc(user.name || "") + '</span>' +
          '<span class="side-user-role">' + (isAdmin ? "Správce" : "Uživatel") + '</span>' +
        '</span>' +
      '</a>';

    var side = document.createElement("nav");
    side.className = "side-nav";
    side.setAttribute("aria-label", "Hlavní menu");
    side.innerHTML = html;
    document.body.insertBefore(side, document.body.firstChild);
  }

  /* Červená tečka u zvonečku (a počet v bočním menu) podle nepřečtených oznámení */
  Fixly.refreshNav = function () {
    var unread = Fixly.data ? Fixly.data.unreadCount() : 0;

    var bell = document.querySelector('.nav-item[data-key="notifications"]');
    if (bell) bell.classList.toggle("has-news", unread > 0);

    var sideBell = document.querySelector('.side-link[data-key="notifications"]');
    if (sideBell) {
      sideBell.classList.toggle("has-news", unread > 0);
      sideBell.querySelector(".side-count").textContent = unread > 99 ? "99+" : String(unread);
      if (unread > 0) sideBell.setAttribute("aria-label", "Oznámení, nepřečtených: " + unread);
      else sideBell.removeAttribute("aria-label");
    }
  };

  /* ---------- Aplikace na ploše telefonu (PWA) ----------
     Service worker funguje jen přes http(s) – při otevření souboru
     přímo z disku (file://) se prostě nespustí. */
  Fixly.pwa = { registration: null };

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register(Fixly.root + "sw.js").then(function (reg) {
      Fixly.pwa.registration = reg;
      Fixly.ready(function () { Fixly.push.check(); });
    }).catch(function () {});
  }

  /* ---------- Upozornění v telefonu ----------
     Zatím je aplikace ukazuje sama při otevření (nová nepřečtená oznámení).
     Skutečné push notifikace i při zavřené aplikaci potřebují backend (Web Push). */
  Fixly.push = {
    supported: function () {
      return "Notification" in window && /^https?:$/.test(location.protocol);
    },

    enable: function (done) {
      if (!this.supported()) { done(false, "unsupported"); return; }
      Notification.requestPermission().then(function (result) {
        done(result === "granted", result);
      });
    },

    check: function () {
      if (!this.supported() || Notification.permission !== "granted") return;
      if (!Fixly.data || !Fixly.data.user.notifyPush) return;

      var items = Fixly.data.unpushed();
      if (!items.length) return;
      Fixly.data.markPushed(items.map(function (n) { return n.id; }));

      items.slice(0, 3).forEach(function (n) {
        var body = n.text.replace(/<[^>]+>/g, "");
        var icon = Fixly.root + "img/icons/icon-192.png";
        var options = { body: body, icon: icon, badge: icon, tag: "fixly-" + n.id };
        if (Fixly.pwa.registration) Fixly.pwa.registration.showNotification("Fixly", options);
        else { try { new Notification("Fixly", options); } catch (e) {} }
      });
    }
  };

  document.addEventListener("DOMContentLoaded", function () {
    paint(root.getAttribute("data-theme"));
    registerServiceWorker();
    /* Navigace potřebuje vědět, kdo je přihlášený – počká na data */
    Fixly.ready(function () {
      buildNav();
      buildSideNav();
      Fixly.refreshNav();
      Fixly.renderAvatars();
    });
  });
})();