/* =========================================================
   Fixly - sdileny skript
   - tmavy / svetly rezim (pamatuje si volbu na vsech strankach)
   - spodni navigace s animovanym krouzkem (jedine misto, kde se spravuje)
   - adresa backendu, prihlasovaci token a volani API (Fixly.api)
   - Fixly.ready: stranky pockaji, az budou data nactena
   Nacita se v <head> kazde stranky (pred js/data.js a js/server.js).
   ========================================================= */
(function () {
  "use strict";

  var root = document.documentElement;
  var Fixly = window.Fixly = window.Fixly || {};

  /* Koren webu (slozka s index.html) - odvodi se z adresy tohoto skriptu,
     takze funguje z index.html i ze stranek ve slozce pages/. */
  var me = document.currentScript && document.currentScript.src;
  Fixly.root = me ? me.replace(/js\/core\.js(\?.*)?$/, "") : "";

  /* Manifest (aplikace na plose telefonu) jen na webu (http/https).
     Ze souboru (dvojklik na index.html) ho prohlizec nacist nesmi
     a v konzoli by na kazde strance byla chyba. */
  if (/^https?:$/.test(location.protocol)) {
    var manifest = document.createElement("link");
    manifest.rel = "manifest";
    manifest.href = Fixly.root + "manifest.webmanifest";
    document.head.appendChild(manifest);
  }

  /* ---------- Nastaveni ---------- */
  Fixly.config = {
    loginUrl: "prihlasovaciObrazovka.html",  /* kam vede "Odhlasit se" */
    apiUrl: apiUrl(),                        /* adresa backendu, null = ukazkovy rezim */
    emailDomain: "oavm.cz"                   /* registrovat se jde jen skolnim e-mailem (stejne jako SKOLNI_DOMENA v backendu) */
  };

  /* Je to skolni e-mail? (napr. novak12345@oavm.cz) */
  Fixly.isSchoolEmail = function (email) {
    var d = Fixly.config.emailDomain;
    return !d || String(email).toLowerCase().slice(-(d.length + 1)) === "@" + d;
  };

  /* Kde bezi backend:
     - stranka otevrena pres Live Server (localhost / 127.0.0.1) -> backend na tomtez pocitaci, port 5000
     - stranka otevrena primo ze souboru (file://) nebo jinde -> ukazkovy rezim s daty v prohlizeci
     Az bude backend na internetu, doplnte jeho adresu do PRODUCTION_API.
     Rucni prepnuti (napr. v konzoli prohlizece):
       localStorage.setItem("fixlyApi", "demo")  -> vzdy ukazkovy rezim
       localStorage.removeItem("fixlyApi")        -> zpet automaticky
     Tlacitko "Ukazkova data" (kdyz backend nebezi) prepne jen do zavreni karty. */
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

  /* ---------- Prihlasovaci token (JWT ze serveru) ---------- */
  Fixly.token = {
    get: function () { try { return localStorage.getItem("fixlyToken"); } catch (e) { return null; } },
    set: function (t) { try { localStorage.setItem("fixlyToken", t); } catch (e) {} },
    clear: function () { try { localStorage.removeItem("fixlyToken"); } catch (e) {} }
  };

  /* ---------- Volani backendu ----------
     Fixly.api("/reports", { method: "POST", body: {...} }) vrati Promise s odpovedi (JSON).
     Pri chybe je v error.message ceska hlaska ze serveru a v error.status kod
     (0 = server neodpovida). */
  Fixly.api = function (path, opts) {
    opts = opts || {};
    var headers = { "Accept": "application/json" };
    var token = Fixly.token.get();
    if (token) headers.Authorization = "Bearer " + token;

    /* cache: "no-store" - vzdy cerstva data ze serveru (i po tlacitku Zpet) */
    var init = { method: opts.method || "GET", headers: headers, cache: "no-store" };
    if (opts.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    /* Male pozadavky (napr. "precteno") se dokonci i kdyz uzivatel mezitim odejde ze stranky */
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

  /* ---------- Hotovo, data jsou nactena ----------
     Skripty stranek se zabali do Fixly.ready(function () { ... }).
     V ukazkovem rezimu se spusti hned, s backendem az po nacteni dat ze serveru. */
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

  /* ---------- Preloader - kostra stranky (sede bloky a radky) ----------
     Ukaze se, kdyz data ze serveru jeste nejsou (pri nacteni z mezipameti
     se vubec nevola). Prazdna stranka pod ni se mezitim schova, at neblika.
     Schova se ve Fixly.setReady. */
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

  /* Zive aktualizace: stranka tu zaregistruje funkci, ktera ji prekresli,
     kdyz ze serveru prijdou nova data (viz js/server.js). Stranka bez ni
     se pri zmene jen tise obnovi. */
  Fixly.refreshHooks = [];
  Fixly.onRefresh = function (fn) { Fixly.refreshHooks.push(fn); };

  /* Vysledek akce - funguje s obycejnou hodnotou (ukazkovy rezim) i s Promise (backend).
     Kdyz se akce nepovede, ukaze hlasku a done se nezavola. */
  Fixly.after = function (result, done, failed) {
    return Promise.resolve(result).then(done, function (err) {
      Fixly.toast((err && err.message) || "Něco se nepovedlo. Zkuste to prosím znovu.", "ti-alert-triangle");
      if (failed) failed(err);
    });
  };

  /* Server neodpovida (nebo vratil chybu) - nabidne zkusit znovu.
     Na vlastnim pocitaci navic nabidne prepnuti na ukazkova data. */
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

  /* Prihlaseni / registrace na vlastnim pocitaci, kdyz backend nebezi:
     zepta se, jestli pokracovat s ukazkovymi daty. Vraci true, kdyz prepnul. */
  Fixly.offerDemo = function () {
    if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return false;
    if (!confirm("Backend neběží (ve složce backend spusťte npm run dev).\n\nPokračovat s ukázkovými daty?")) return false;
    switchToDemo();
    return true;
  };

  /* Po prihlaseni / registraci pres backend: ulozi token a zakladni udaje.
     Vraci roli pro web ("spravce" / "uzivatel"). */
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

  /* Nazvy stranek na jednom miste - kdyz neco prejmenujes, zmen to jen tady.
     Kazda role ma svou sadu stranek; Nastaveni a formular nahlaseni jsou spolecne. */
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

  /* Vychozi sada; js/data.js ji hned prepne podle role prihlaseneho uzivatele */
  Fixly.pages = Fixly.pagesByRole.uzivatel;

  /* Ochrana proti vlozeni HTML do textu (komentare, nazvy zavad...) */
  Fixly.esc = function (text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  /* ---------- Kratka hlaska dole (toast) ---------- */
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

  /* ---------- Spodni vysouvaci panel (sheet) ----------
     Fixly.sheet("idOverlaye") vrati { open, close }. Zavira se krizkem
     (.sheet-close), kliknutim mimo panel a klavesou Esc. */
  Fixly.sheet = function (id) {
    var overlay = document.getElementById(id);
    function open() {
      overlay.classList.add("open");
      document.body.style.overflow = "hidden";   /* stranka pod panelem se neposouva */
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

  /* ---------- Filtr podle budovy a patra (seznamy hlaseni) ----------
     Fixly.placeFilter(element, onChange) vykresli volbu budovy a patra
     a vrati { matches(report), active() }. Nabizi jen budovy, ktere uz
     maji zarazene mistnosti. */
  /* Skola -> budova: OA ma tri budovy, VOS je sama budovou */
  Fixly.SCHOOLS = [
    { name: "OA", buildings: ["Školka", "Věž", "Hlavní budova"] },
    { name: "VOŠ", buildings: ["VOŠ"] },
    { name: "Ostatní", buildings: ["Ostatní"] }   /* napr. koridor mezi budovami, bez pater */
  ];
  Fixly.BUILDINGS = ["Školka", "Věž", "Hlavní budova", "VOŠ", "Ostatní"];
  Fixly.schoolOf = function (building) {
    for (var i = 0; i < Fixly.SCHOOLS.length; i++) {
      if (Fixly.SCHOOLS[i].buildings.indexOf(building) !== -1) return Fixly.SCHOOLS[i].name;
    }
    return "";
  };
  /* Patra, ktera sprava mistnosti nabizi i bez mistnosti */
  Fixly.BUILDING_FLOORS = {
    "Školka": ["přízemí", "2. patro", "3. patro"],
    "Věž": ["přízemí", "2. patro", "3. patro"],
    "Hlavní budova": ["přízemí", "2. patro", "3. patro"],
    "VOŠ": ["přízemí", "2. patro", "3. patro", "4. patro"]
  };
  /* Razeni pater: prizemi vzdy prvni, pak podle cisla */
  Fixly.compareFloors = function (a, b) {
    var rank = function (f) { return f === "přízemí" ? 0 : 1; };
    return rank(a) - rank(b) || a.localeCompare(b, "cs", { numeric: true });
  };

  /* Mistnost i s umistenim: "4.D (OA, Hlavni budova, 3. patro)" */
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
    /* nabizi jen skoly a budovy, ktere uz maji zarazene mistnosti */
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
      return f.sort(Fixly.compareFloors);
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

  /* ---------- Filtr podle priority (seznamy hlaseni) ----------
     Vykresli stitky Vsechny / Vysoka / Stredni / Nizka do el. */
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

  /* ---------- Textove pole, ktere roste s textem ---------- */
  Fixly.autosize = function (textarea) {
    function fit() {
      textarea.style.height = "auto";
      textarea.style.height = Math.min(textarea.scrollHeight, 160) + "px";
    }
    textarea.addEventListener("input", fit);
    fit();
    return fit;
  };

  /* ---------- Zmenseni fotky pred ulozenim ----------
     Fotka z mobilu ma klidne 5 MB - zmensime ji, at se vejde do uloziste
     (a pozdeji at se rychle posila na server). Vraci data URL (JPEG). */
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

  /* ---------- Fotka pres celou obrazovku ----------
     Fixly.lightbox(src) - jedna fotka
     Fixly.lightbox(seznamFotek, index, nahled) - vic fotek, listuje se sipkami / klavesami / svihnutim.
     nahled(i) vrati <img> male fotky na strance: fotka se z nej plynule zvetsi
     a pri zavreni se do nej zase vrati. */
  var lb = { list: [], index: 0, origin: null, box: null, img: null, busy: false };
  var LB_EASE = "cubic-bezier(.2, .8, .2, 1)";

  function lbReduced() {
    return !Element.prototype.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  /* Nahled, ze ktereho fotka "vyleti" (jen kdyz je na strance videt) */
  function lbThumb(i) {
    var el = lb.origin ? lb.origin(i) : null;
    if (!el || !el.isConnected) return null;
    var r = el.getBoundingClientRect();
    return r.width && r.height ? el : null;
  }

  /* Klicovy snimek "fotka lezi presne na nahledu": zmensit, posunout a oriznout
     na tvar nahledu (nahled je ctverec, velka fotka cela) */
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
    /* Pri listovani nova fotka prijede ze strany */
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
    box.classList.add("closing");   /* pozadi a tlacitka zmizi */

    function done() {
      box.classList.remove("open", "closing");
      if (thumb) thumb.style.visibility = "";
      lb.busy = false;
    }
    lb.busy = true;

    if (thumb) {
      thumb.style.visibility = "hidden";   /* fotka se "vraci" na sve misto */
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

    /* Svihnuti prstem do strany */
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

    /* Az je fotka pripravena (zname jeji velikost), vyleti z nahledu */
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

  /* Fotky v detailu hlaseni: prvni velka, ostatni jako nahledy pod ni */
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

  /* ---------- Avatar s inicialami ----------
     Kdyz uzivatel nema vlastni fotku, ukaze se krouzek s inicialami (napr. "NT"). */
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

  /* ---------- Tmavy / svetly rezim ---------- */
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

  paint(readTheme());   /* hned na zacatku, at stranka neblika */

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

  /* ---------- Spodni navigace ---------- */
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
    /* Spravce: mistnosti a kategorie */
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

    /* Vykresli vlnku, krouzek i ikony pro danou polohu krouzku */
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

    /* Start: pokud uzivatel prisel z jine zalozky, krouzek dojede odtud */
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
      moveTo(current, prevX);   /* krouzek dojede z mista, odkud uzivatel prisel */
    }
    remember(current);

    /* Kliknuti: na stranku se prejde HNED (bez cekani na animaci).
       Krouzek se k nove ikone rozjede uz na nove strance - viz vyse. */
    items.forEach(function (a, i) {
      a.addEventListener("click", function (e) {
        if (i === current) e.preventDefault();
      });
    });

    /* Navrat tlacitkem Zpet (stranka se vrati z pameti prohlizece) */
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

  /* ---------- Bocni menu pro pocitac ----------
     Na sirokych obrazovkach (od 1024 px) nahradi spodni listu - vzhled je v desktop.css.
     Na mobilu je schovane, takze tam se nic nemeni. */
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

    /* Aktivni polozka: podle nazvu souboru, jinak podle data-active spodni listy
       (napr. detail hlaseni patri pod "Prehled hlaseni") */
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

  /* Cervena tecka u zvonecku (a pocet v bocnim menu) podle neprectenych oznameni */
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

  /* ---------- Aplikace na plose telefonu (PWA) ----------
     Service worker funguje jen pres http(s) - pri otevreni souboru
     primo z disku (file://) se proste nespusti. */
  Fixly.pwa = { registration: null };

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || !/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register(Fixly.root + "sw.js").then(function (reg) {
      Fixly.pwa.registration = reg;
      Fixly.ready(function () { Fixly.push.check(); });
    }).catch(function () {});
  }

  /* ---------- Upozorneni v telefonu ----------
     Zatim je aplikace ukazuje sama pri otevreni (nova neprectena oznameni).
     Skutecne push notifikace i pri zavrene aplikaci potrebuji backend (Web Push). */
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
    /* Navigace potrebuje vedet, kdo je prihlaseny - pocka na data */
    Fixly.ready(function () {
      buildNav();
      buildSideNav();
      Fixly.refreshNav();
      Fixly.renderAvatars();
    });
  });
})();