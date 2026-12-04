/* =========================================================
   Fixly – Mapa školy (Obchodní akademie Valašské Meziříčí)

   Přehled: celý areál – skutečný tvar budov z OpenStreetMap
   (podle leteckých snímků a katastru), v metrech, sever nahoře.
   Klepnutí na budovu: mapa se k ní plynule přiblíží a natočí,
   ostatní budovy zmizí a zůstane půdorys s místnostmi (ROOM_PLANS).

   Místnosti se k budovám a patrům přiřazují podle názvu (placeRoom).
   Tvar místností v půdorysu je v ROOM_PLANS – souřadnice v metrech
   od levého horního rohu natočené budovy (stejně jako na obrázcích
   _navrhy/plan-*.png, podle kterých se místnosti kreslí).
   ========================================================= */
Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;

  document.getElementById("backBtn").setAttribute("href", Fixly.pages.home);

  /* ---------- Budovy (obrysy v metrech) ----------
     angle = o kolik stupňů budovu v půdorysu natočit, ať jsou zdi rovně */
  var MAP_W = 144.8, MAP_H = 165.4;
  var BUILDINGS = [
    { key: "hlavni", name: "Hlavní budova", label: [52, 129], angle: 23.7,
      shape: "76.2,118 80.1,126.9 46.7,141.5 46.4,140.8 35.2,145.7 28.8,132 27,128.1 27.8,127.7 27.9,127.9 38.3,123.5 38.2,123.3 44.9,120.5 45.6,122.1 61.6,115.1 62.7,117.4 66.2,115.8 67.1,117.9 68.6,121.3" },
    { key: "vez", name: "Věž", label: [21, 147], angle: 23.7,
      shape: "35.2,145.7 36.8,149.1 24.7,154.4 25.9,157.5 21.9,159.2 20.9,156.9 15.2,159.4 13,154.4 12.3,154.7 8.2,145.4 8.8,145.1 6,138.8 22.6,131.6 23.8,134.3 28.5,132.2 28.8,132" },
    { key: "telocvicna", name: "Tělocvična", label: [77, 107], angle: 23.7,
      shape: "68.6,121.3 67.1,117.9 66.2,115.8 57.8,97.1 79.9,87.4 80.9,89.6 82.6,93.4 85.4,92.2 97.7,120.3 80.6,127.8 80.1,126.9 76.2,118" },
    { key: "koridor", name: "Koridor", label: [104, 76], angle: -17.7,
      shape: "100.6,53.6 90.4,85.6 80.9,89.6 82.6,93.4 85.4,92.2 92.1,88.9 102.3,57.3" },
    { key: "skolka", name: "Školka", label: [113, 32], angle: 24.6,
      shape: "113.3,23.2 121.4,40.9 120.6,41.3 121.9,43.8 134.6,38 138.8,46.8 133.6,49.3 133.2,48.4 109.6,59.2 110,60 104.8,62.5 102.3,57.3 100.6,53.6 113.3,47.7 112.1,45.1 111.3,45.5 101.4,24.5 75.2,27.9 74.1,19.1 92.2,16.8 91.6,11.6 104.1,9.9 112.6,6 113.5,8 111.7,8.8 113.7,13.3 124.8,8.2 128.6,16.2" }
  ];

  /* ---------- Rozvržení místností v půdorysu ----------
     ROOM_PLANS[budova][patro] = [{ name: "217", x: 2, y: 1, w: 8, h: 6 }, …]
     (x, y, w, h v metrech od levého horního rohu natočené budovy).
     Zatím prázdné – doplní se podle nákresu. */
  var ROOM_PLANS = {
    hlavni: {}, vez: {}, telocvicna: {}, koridor: {}, skolka: {}
  };

  /* ---------- Kde místnost leží (budova + patro, 0 = přízemí) ---------- */
  function floorFromName(n) {
    if (/přízemí/.test(n)) return 0;
    var m = n.match(/(\d)\.\s*patr/);
    return m ? Number(m[1]) : 0;
  }

  function placeRoom(name) {
    var n = name.toLowerCase().trim();
    if (/školka/.test(n)) return { b: "skolka", f: 0 };
    if (n === "koridor") return { b: "koridor", f: 0 };
    if (/^tv\b|^tv\d|^tv-|\btv$/.test(n)) return { b: "telocvicna", f: 0 };
    if (/věž/.test(n)) return { b: "vez", f: floorFromName(n) };
    if (/^\d{3}v$/.test(n)) return { b: "vez", f: Number(n.charAt(0)) };   /* 204V = věž, 2. patro */
    if (/hlavní/.test(n)) return { b: "hlavni", f: floorFromName(n) };
    if (/^\d{3}$/.test(n)) return { b: "hlavni", f: Number(n.charAt(0)) }; /* 217 = hlavní, 2. patro */
    if (/^(vestibul|recepce|sekretariát)$/.test(n)) return { b: "hlavni", f: 0 };
    /* místnost zakreslená v půdorysu, i když podle názvu nepasuje */
    for (var bk in ROOM_PLANS) {
      for (var f in ROOM_PLANS[bk]) {
        if (ROOM_PLANS[bk][f].some(function (r) { return r.name.toLowerCase() === n; })) return { b: bk, f: Number(f) };
      }
    }
    return null;
  }

  function floorLabel(f) { return f === 0 ? "Přízemí" : f + ". patro"; }

  /* ---------- Geometrie ---------- */
  function points(shape) {
    return shape.split(" ").map(function (p) { return p.split(",").map(Number); });
  }

  function rotate(p, deg, c) {
    var a = deg * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    var dx = p[0] - c[0], dy = p[1] - c[1];
    return [c[0] + dx * cos - dy * sin, c[1] + dx * sin + dy * cos];
  }

  /* Střed, natočené body a ohraničení (v natočeném rámu) každé budovy */
  BUILDINGS.forEach(function (b) {
    var pts = points(b.shape);
    b.c = [
      pts.reduce(function (s, p) { return s + p[0]; }, 0) / pts.length,
      pts.reduce(function (s, p) { return s + p[1]; }, 0) / pts.length
    ];
    var r = pts.map(function (p) { return rotate(p, b.angle, b.c); });
    var xs = r.map(function (p) { return p[0]; }), ys = r.map(function (p) { return p[1]; });
    b.box = { x: Math.min.apply(null, xs), y: Math.min.apply(null, ys) };
    b.box.w = Math.max.apply(null, xs) - b.box.x;
    b.box.h = Math.max.apply(null, ys) - b.box.y;
  });

  function byKey(key) { return BUILDINGS.filter(function (b) { return b.key === key; })[0]; }

  /* ---------- Data: místnosti a otevřené závady ---------- */
  var rooms, openByRoom;

  function collect() {
    openByRoom = {};
    data.reports().forEach(function (r) {
      if (!data.isOpen(r)) return;
      (openByRoom[r.room] = openByRoom[r.room] || []).push(r);
    });

    rooms = { other: [] };
    BUILDINGS.forEach(function (b) { rooms[b.key] = {}; });
    data.rooms().forEach(function (name) {
      var p = placeRoom(name);
      if (!p) { rooms.other.push(name); return; }
      (rooms[p.b][p.f] = rooms[p.b][p.f] || []).push(name);
    });
    /* patra, která mají zakreslené místnosti, ať jsou vidět i bez místností v aplikaci */
    BUILDINGS.forEach(function (b) {
      Object.keys(ROOM_PLANS[b.key]).forEach(function (f) { rooms[b.key][f] = rooms[b.key][f] || []; });
    });
  }

  function openCount(names) {
    return names.reduce(function (s, n) { return s + (openByRoom[n] ? openByRoom[n].length : 0); }, 0);
  }

  function buildingRooms(key) {
    var all = [];
    Object.keys(rooms[key]).forEach(function (f) { all = all.concat(rooms[key][f]); });
    return all;
  }

  function floorsOf(key) {
    return Object.keys(rooms[key]).map(Number).sort(function (a, b) { return a - b; });
  }

  function faultsText(n) {
    return n === 1 ? "1 otevřená závada" : n < 5 ? n + " otevřené závady" : n + " otevřených závad";
  }

  /* ---------- Mapa ---------- */
  var svg = document.getElementById("mapSvg");
  var current = null;     /* vybraná budova (null = celá škola) */
  var currentFloor = 0;
  var view = { angle: 0, x: 0, y: 0, w: MAP_W, h: MAP_H, key: null };   /* co je právě vidět */
  var anim = null;
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function renderMap() {
    svg.innerHTML =
      '<g id="world">' + BUILDINGS.map(function (b) {
        var count = openCount(buildingRooms(b.key));
        var bx = b.label[0], by = b.label[1];
        return '<g class="bld' + (count ? " has-open" : "") + (current === b.key ? " active" : "") + '" data-key="' + b.key + '" ' +
            'tabindex="0" role="button" aria-label="' + esc(b.name) + (count ? ", otevřené závady: " + count : "") + '">' +
          '<polygon points="' + b.shape + '" vector-effect="non-scaling-stroke"></polygon>' +
          '<g class="bld-text"><text class="bld-label" x="' + bx + '" y="' + by + '">' + esc(b.name) + '</text>' +
          (count ? '<g class="bld-badge"><circle cx="' + (bx + b.name.length * 1.15 + 3.5) + '" cy="' + (by - 1.4) + '" r="3.2"></circle>' +
                   '<text x="' + (bx + b.name.length * 1.15 + 3.5) + '" y="' + (by - 0.1) + '">' + count + '</text></g>' : "") +
          '</g></g>';
      }).join("") + '</g>' +
      '<g id="plan"></g>';
    applyView();
    renderPlan();
  }

  /* Nastaví natočení světa a výřez (viewBox) podle `view` */
  function applyView() {
    var world = document.getElementById("world");
    var b = view.key ? byKey(view.key) : null;
    world.setAttribute("transform", b ? "rotate(" + view.angle + " " + b.c[0] + " " + b.c[1] + ")" : "");
    svg.setAttribute("viewBox", view.x + " " + view.y + " " + view.w + " " + view.h);
  }

  /* Výřez pro budovu: celá budova s okrajem, ne příliš placatý */
  function targetFor(b) {
    var pad = Math.max(b.box.w, b.box.h) * 0.08 + 2;
    var w = b.box.w + pad * 2;
    var top = w * 0.1;    /* místo nahoře pro tlačítko „Celá škola“ */
    var h = Math.max(b.box.h + pad * 2, w * 0.55) + top;
    return { angle: b.angle, x: b.box.x + b.box.w / 2 - w / 2, y: b.box.y + b.box.h / 2 - (h + top) / 2, w: w, h: h, key: b.key };
  }

  var FULL = { angle: 0, x: 0, y: 0, w: MAP_W, h: MAP_H };

  /* Plynulý přechod mezi dvěma výřezy (přiblížení / oddálení / jiná budova) */
  function animateTo(target, done) {
    if (anim) cancelAnimationFrame(anim);
    var from = { angle: view.angle, x: view.x, y: view.y, w: view.w, h: view.h };
    var key = target.key || view.key;     /* při oddalování točíme kolem té budovy, ze které jedeme */
    var fromB = view.key && view.key !== key ? byKey(view.key) : null;

    /* Z jedné budovy rovnou na jinou: nejdřív zpět do přehledu, pak na ni */
    if (fromB && target.key) {
      animateTo(Object.assign({ key: view.key }, FULL), function () { view.key = null; animateTo(target, done); });
      return;
    }

    view.key = key;
    var dur = reduceMotion ? 0 : 650, t0 = performance.now();
    function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
    function step(now) {
      var p = dur ? Math.min((now - t0) / dur, 1) : 1, e = ease(p);
      ["angle", "x", "y", "w", "h"].forEach(function (k) { view[k] = from[k] + (target[k] - from[k]) * e; });
      applyView();
      if (p < 1) anim = requestAnimationFrame(step);
      else { anim = null; if (!target.key) view.key = null; applyView(); if (done) done(); }
    }
    anim = requestAnimationFrame(step);
  }

  /* ---------- Půdorys vybrané budovy ---------- */
  function renderPlan() {
    var layer = document.getElementById("plan");
    var b = current ? byKey(current) : null;
    svg.classList.toggle("zoomed", !!b);
    if (!b) { layer.innerHTML = ""; return; }

    var plan = (ROOM_PLANS[b.key] || {})[currentFloor] || [];
    var fs = Math.max(b.box.w, b.box.h) / 34;    /* velikost písma podle velikosti budovy */

    if (!plan.length) {
      layer.innerHTML = '<text class="plan-empty" x="' + (b.box.x + b.box.w / 2) + '" y="' + (b.box.y + b.box.h / 2) + '" ' +
        'font-size="' + fs + '">' + esc(b.name) + ' · ' + floorLabel(currentFloor) + '</text>';
      return;
    }

    layer.innerHTML = plan.map(function (r) {
      var n = openByRoom[r.name] ? openByRoom[r.name].length : 0;
      var x = b.box.x + r.x, y = b.box.y + r.y;
      var size = Math.min(fs, r.w / Math.max(r.name.length * 0.62, 1), r.h * 0.4);
      return '<g class="plan-room' + (n ? " has-open" : "") + '" data-room="' + esc(r.name) + '" tabindex="0" role="button" ' +
          'aria-label="' + esc(r.name) + (n ? ", " + faultsText(n) : "") + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + r.w + '" height="' + r.h + '" rx="0.4" vector-effect="non-scaling-stroke"></rect>' +
        '<text x="' + (x + r.w / 2) + '" y="' + (y + r.h / 2 + size * 0.35) + '" font-size="' + size + '">' + esc(r.name) + '</text>' +
        (n ? '<circle class="plan-dot" cx="' + (x + r.w - size * 0.9) + '" cy="' + (y + size * 0.9) + '" r="' + size * 0.45 + '"></circle>' : "") +
      '</g>';
    }).join("");
  }

  /* ---------- Výběr budovy ---------- */
  function selectBuilding(key) {
    if (key === current) return;
    current = key;
    if (key) {
      var floors = floorsOf(key);
      if (floors.indexOf(currentFloor) === -1) currentFloor = floors.length ? floors[0] : 0;
    }
    renderMap();
    renderTabs();
    renderPanel();
    animateTo(key ? targetFor(byKey(key)) : FULL);
  }

  svg.addEventListener("click", function (e) {
    var room = e.target.closest(".plan-room");
    if (room) { openRoom(room.getAttribute("data-room")); return; }
    var g = e.target.closest(".bld");
    if (g && !current) selectBuilding(g.getAttribute("data-key"));
  });
  svg.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var room = e.target.closest(".plan-room");
    var g = e.target.closest(".bld");
    if (room) { e.preventDefault(); openRoom(room.getAttribute("data-room")); }
    else if (g && !current) { e.preventDefault(); selectBuilding(g.getAttribute("data-key")); }
  });

  document.getElementById("zoomOut").addEventListener("click", function () { selectBuilding(null); });

  /* Přepínač budov nad mapou („Celá škola“ + budovy) */
  function renderTabs() {
    var all = BUILDINGS.reduce(function (s, b) { return s + openCount(buildingRooms(b.key)); }, 0);
    document.getElementById("bldTabs").innerHTML =
      '<button type="button" class="tab-btn' + (!current ? " active" : "") + '" role="tab" aria-selected="' + !current + '" data-key="">' +
        '<i class="ti ti-map-2" aria-hidden="true"></i>Celá škola' +
        (all ? '<span class="tab-count">' + all + '</span>' : "") + '</button>' +
      BUILDINGS.map(function (b) {
        var count = openCount(buildingRooms(b.key));
        return '<button type="button" class="tab-btn' + (current === b.key ? " active" : "") + '" role="tab" ' +
          'aria-selected="' + (current === b.key) + '" data-key="' + b.key + '">' + esc(b.name) +
          (count ? '<span class="tab-count" aria-label="otevřené závady">' + count + '</span>' : "") + '</button>';
      }).join("");
    document.getElementById("zoomOut").hidden = !current;
  }

  document.getElementById("bldTabs").addEventListener("click", function (e) {
    var t = e.target.closest(".tab-btn");
    if (t) selectBuilding(t.getAttribute("data-key") || null);
  });

  /* ---------- Panel vedle mapy ---------- */
  function roomTile(name) {
    var n = openByRoom[name] ? openByRoom[name].length : 0;
    return '<button type="button" class="room' + (n ? " has-open" : "") + '" data-room="' + esc(name) + '">' +
      '<span class="room-name">' + esc(name) + '</span>' +
      '<span class="room-meta">' +
        (n ? '<i class="ti ti-alert-circle" aria-hidden="true"></i>' + faultsText(n)
           : '<i class="ti ti-map-pin" aria-hidden="true"></i>Bez závad') +
      '</span>' +
    '</button>';
  }

  function buildingTile(b) {
    var n = openCount(buildingRooms(b.key));
    var count = buildingRooms(b.key).length;
    return '<button type="button" class="room' + (n ? " has-open" : "") + '" data-building="' + b.key + '">' +
      '<span class="room-name">' + esc(b.name) + '</span>' +
      '<span class="room-meta">' +
        (n ? '<i class="ti ti-alert-circle" aria-hidden="true"></i>' + faultsText(n)
           : '<i class="ti ti-door" aria-hidden="true"></i>' + (count ? count + " místností" : "Bez závad")) +
      '</span>' +
    '</button>';
  }

  function renderPanel() {
    var b = current ? byKey(current) : null;
    var tabs = document.getElementById("floorTabs");

    if (!b) {
      /* Celá škola: přehled budov */
      var all = BUILDINGS.reduce(function (s, x) { return s + openCount(buildingRooms(x.key)); }, 0);
      document.getElementById("buildingName").textContent = "Budovy";
      document.getElementById("buildingCount").textContent = all ? faultsText(all) : "Bez otevřených závad";
      document.getElementById("buildingCount").className = "side-count" + (all ? " bad" : "");
      tabs.innerHTML = "";
      document.getElementById("roomGrid").innerHTML = BUILDINGS.map(buildingTile).join("");
      return;
    }

    var count = openCount(buildingRooms(b.key));
    document.getElementById("buildingName").textContent = b.name;
    document.getElementById("buildingCount").textContent = count ? faultsText(count) : "Bez otevřených závad";
    document.getElementById("buildingCount").className = "side-count" + (count ? " bad" : "");

    var floors = floorsOf(b.key);
    tabs.innerHTML = floors.length > 1 ? floors.map(function (f) {
      var c = openCount(rooms[b.key][f]);
      return '<button type="button" class="filter-chip' + (f === currentFloor ? " active" : "") + '" role="tab" ' +
        'data-floor="' + f + '" aria-selected="' + (f === currentFloor) + '">' +
        floorLabel(f) + (c ? '<span class="chip-dot" aria-label="otevřené závady"></span>' : "") + '</button>';
    }).join("") : "";

    var list = (rooms[b.key][currentFloor] || []).slice().sort(function (x, y) { return x.localeCompare(y, "cs", { numeric: true }); });
    document.getElementById("roomGrid").innerHTML = list.length
      ? list.map(roomTile).join("")
      : '<p class="room-empty">Pro tuto budovu zatím nejsou v aplikaci žádné místnosti. Závadu můžete nahlásit jako „Jiné místo“.</p>';
  }

  document.getElementById("floorTabs").addEventListener("click", function (e) {
    var t = e.target.closest(".filter-chip");
    if (!t) return;
    currentFloor = Number(t.getAttribute("data-floor"));
    renderPanel();
    renderPlan();
  });

  function renderOther() {
    var panel = document.getElementById("otherPanel");
    var list = rooms.other.slice().sort(function (x, y) { return x.localeCompare(y, "cs", { numeric: true }); });
    panel.style.display = list.length ? "" : "none";
    document.getElementById("otherGrid").innerHTML = list.map(roomTile).join("");
  }

  /* ---------- Detail místnosti ---------- */
  var sheet = Fixly.sheet("roomSheet");

  function openRoom(name) {
    var p = placeRoom(name);
    var b = p && byKey(p.b);
    document.getElementById("roomSheetTitle").textContent = name;
    document.getElementById("roomSheetPlace").textContent = b ? b.name + " · " + floorLabel(p.f) : "Místo bez přiřazené budovy";

    var list = openByRoom[name] || [];
    document.getElementById("roomReports").innerHTML = list.length
      ? list.map(function (r) {
          return '<a class="room-report ' + r.status + '" href="' + Fixly.pages.detail + '?id=' + r.id + '">' +
            '<span class="room-report-title">' + esc(r.title) + '</span>' +
            '<span class="status-badge ' + r.status + '">' + esc(data.statusLabel[r.status]) + '</span>' +
          '</a>';
        }).join("")
      : '<p class="room-none"><i class="ti ti-circle-check" aria-hidden="true"></i>Tady teď žádná otevřená závada není.</p>';

    document.getElementById("roomReportBtn").setAttribute("href", Fixly.pages.report + "?mistnost=" + encodeURIComponent(name));
    sheet.open();
  }

  document.querySelector(".page").addEventListener("click", function (e) {
    var bt = e.target.closest("[data-building]");
    if (bt) { selectBuilding(bt.getAttribute("data-building")); return; }
    var t = e.target.closest(".room");
    if (t && t.hasAttribute("data-room")) openRoom(t.getAttribute("data-room"));
  });

  /* ---------- Spuštění ---------- */
  function renderAll() {
    collect();
    renderMap();
    renderTabs();
    renderPanel();
    renderOther();
  }

  renderAll();
  Fixly.onRefresh(renderAll);   /* nové závady se na mapě ukážou samy */

  /* mapaSkoly.html?budova=skolka → rovnou přiblížit na budovu */
  var startKey = new URLSearchParams(window.location.search).get("budova");
  if (startKey && byKey(startKey)) selectBuilding(startKey);
});
