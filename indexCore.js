/* =========================================================
   Fixly – sdílený skript
   - tmavý / světlý režim (pamatuje si volbu na všech stránkách)
   - spodní navigace s animovaným kroužkem (jediné místo, kde se spravuje)
   Načítá se v <head> každé stránky (před indexData.js).
   ========================================================= */
(function () {
  "use strict";

  var root = document.documentElement;
  var Fixly = window.Fixly = window.Fixly || {};

  /* ---------- Nastavení ---------- */
  Fixly.config = {
    loginUrl: "index.html"          /* kam vede „Odhlásit se" – změň podle své přihlašovací stránky */
  };

  /* Názvy stránek na jednom místě – když něco přejmenuješ, změň to jen tady */
  Fixly.pages = {
    home: "uzivatelHlavni.html",
    list: "uzivatelSeznam.html",
    report: "uzivatelNahlasitPoruchu.html",
    detail: "uzivatelDetailPoruchy.html",
    notifications: "uzivatelOznameni.html",
    settings: "uzivatelNastaveni.html"
  };

  /* Ochrana proti vložení HTML do textu (komentáře, názvy závad…) */
  Fixly.esc = function (text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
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
    var defs = [
      ["home", P.home, "ti-home", "Domů"],
      ["list", P.list, "ti-layout-list", "Seznam"],
      ["notifications", P.notifications, "ti-bell", "Oznámení"],
      ["settings", P.settings, "ti-settings", "Nastavení"]
    ];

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

  /* Červená tečka u zvonečku podle nepřečtených oznámení */
  Fixly.refreshNav = function () {
    var bell = document.querySelector('.nav-item[data-key="notifications"]');
    if (!bell) return;
    var unread = Fixly.data ? Fixly.data.unreadCount() : 0;
    bell.classList.toggle("has-news", unread > 0);
  };

  /* Profilovka uživatele (pokud si nahrál vlastní); jinak zůstane profile_pic.jpg.
     Když se obrázek nenačte, ukáže se ikonka člověka. */
  function avatarFallbacks() {
    var photo = Fixly.data && Fixly.data.user.photo;

    document.querySelectorAll("img[data-avatar]").forEach(function (img) {
      if (photo) img.src = photo;

      function swap() {
        var icon = document.createElement("i");
        icon.className = "ti ti-user";
        icon.setAttribute("aria-hidden", "true");
        img.replaceWith(icon);
      }
      if (img.complete && img.naturalWidth === 0) swap();
      else img.addEventListener("error", swap);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    paint(root.getAttribute("data-theme"));
    buildNav();
    Fixly.refreshNav();
    avatarFallbacks();
  });
})();