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
      /* obrys podle mapy, severní část upravená podle nákresu (kus, který ve skutečnosti není, je pryč) */
      shape: "113.3,23.2 121.4,40.9 120.6,41.3 121.9,43.9 134.7,38.0 138.7,46.8 133.6,49.2 133.2,48.4 109.5,59.2 109.9,60.0 104.6,62.4 102.3,57.3 100.6,53.6 113.3,47.8 112.1,45.1 111.3,45.5 101.4,24.5 75.2,27.9 74.1,19.1 92.2,16.8 98.0,15.7 96.8,13.1 101.4,11.0 103.2,14.8 108.7,13.9 111.2,12.8 111.8,14.1 113.7,13.2 124.8,8.1 128.5,16.2" }
  ];

  /* ---------- Rozvržení místností v půdorysu ----------
     ROOM_PLANS[budova][patro] = [{ name, pts: [[x, y], …], type? }, …]
     x, y = metry od levého horního rohu natočené budovy
     (stejně jako mřížka na obrázcích _navrhy/plan-*.png).
     type: "corridor" = chodba, "stairs" = schody, "void" = část bez tohoto patra
     (jen pro orientaci, nejdou rozkliknout).
     Místnosti jsou vždy pravoúhlé – R(x1, y1, x2, y2) = obdélník od rohu k rohu. */
  function R(x1, y1, x2, y2) { return [[x1, y1], [x2, y1], [x2, y2], [x1, y2]]; }

  var ROOM_PLANS = {
    hlavni: {}, vez: {},
    telocvicna: {
      0: [   /* podle nákresu */
        { name: "chodba", type: "corridor", pts: R(5, 0, 8.4, 26.5) },
        { name: "TV šatny 4", label: "šatny 4", pts: R(0, 0, 5, 3.2) },
        { name: "WC TV muži", label: "WC M", pts: R(0, 3.2, 5, 6.8) },
        { name: "TV šatny 3", label: "šatny 3", pts: R(0, 6.8, 5, 9.9) },
        { name: "kabinet TV", label: "kabinet", pts: R(0, 9.9, 5, 13) },
        { name: "TV šatny 2", label: "šatny 2", pts: R(0, 13, 5, 16.3) },
        { name: "WC TV ženy", label: "WC Ž", pts: R(0, 16.3, 5, 19) },
        { name: "TV šatny 1", label: "šatny 1", pts: R(0, 19, 5, 22.4) },
        { name: "TV sklad (míče, pálky)", label: "sklad", pts: R(0, 22.4, 5, 26.5) },
        { name: "TV posilovna", label: "posilovna", pts: R(8.4, 0, 24.2, 6.6) },
        { name: "TV", label: "tělocvična", pts: R(8.4, 6.6, 27.2, 37.3) }
      ]
    },
    /* koridor je celý jedna chodba – jedna místnost přes celý obrys budovy */
    /* labelAt = kam dát popisek (zlomek šířky a výšky budovy) – doprostřed rovné části chodby */
    koridor: { 0: [{ name: "koridor", outline: true, vertical: true, labelAt: [0.87, 0.4] }] },
    skolka: {
      0: [   /* podle nákresu (přízemí) */
        { name: "chodba", type: "corridor", pts: [[15.2,3.9],[20.1,5.5],[25.8,6.8],[30.9,8.2],[36.3,9.7],[39,9.7],[39,11.1],[53.3,11.1],[53.3,12.9],[36.5,12.9],[36.5,21],[25.2,21],[25.2,16.3],[12.5,12.4]] },
        { name: "chodba", type: "corridor", pts: [[26.4,39.5],[35.7,39.5],[35.8,42.4],[36.1,42.4],[36.1,44.9],[12.4,44.9],[12.4,42.4],[26.4,42.4]] },
        { name: "schody", type: "stairs", pts: R(31.3, 9.1, 33.9, 14.5) },
        { name: "schody", type: "stairs", pts: R(30.1, 44.9, 36.1, 51.2) },
        /* P149 leží v šikmém křídle – obdélník natočený podle křídla */
        { name: "P149", pts: [[2.7,0],[15.2,3.9],[12.5,12.4],[0,8.5]] },
        { name: "WC školka ženy", label: "WC Ž", pts: R(25.8, 4, 30.9, 8.2) },
        { name: "WC školka muži", label: "WC M", pts: R(25.2, 16.3, 29.9, 21) },
        { name: "P128", pts: R(36.5, 12.9, 45, 20) },
        { name: "P129", pts: R(45, 12.9, 53.3, 20) },
        { name: "šatny školka", pts: R(25.4, 21, 36.6, 39.5) },
        { name: "kabinet školka", label: "kabinet", pts: R(12.4, 44.9, 18.2, 52.1) },
        { name: "125", pts: R(18.2, 44.9, 30.1, 51.2) },
        { name: "INFO", pts: [[36.1,42.4],[49.9,42.4],[49.9,52.1],[44.2,52.1],[44.2,51.2],[36.1,51.2]] }
      ],
      2: [   /* podle nákresu (2. patro) – západní křídlo a střed nad šatnami jsou jen přízemní */
        { name: "jen přízemí", type: "void", pts: [[2.7,0],[20.1,5.5],[25.8,6.8],[25.8,4],[30.9,4],[30.9,8.2],[31.2,8.3],[31.2,15],[25.2,16.3],[0,8.5]] },
        { name: "jen přízemí", type: "void", pts: [[25.2,16.3],[31.2,15],[36.4,15],[36.4,20],[36.6,20],[36.6,39.5],[35.7,39.5],[35.8,42.4],[26.4,42.4],[26.4,39.5],[25.5,39.5]] },
        { name: "chodba", type: "corridor", pts: [[31.2,8.3],[36.3,9.7],[39,9.7],[39,11.1],[48,11.1],[48,15],[31.2,15]] },
        { name: "chodba", type: "corridor", pts: [[31.6,42.4],[44.1,42.4],[44.1,51.2],[18.1,51.2],[18.1,47.3],[31.6,47.3]] },
        { name: "schody", type: "stairs", pts: R(31.3, 9.1, 33.9, 14.5) },
        { name: "schody", type: "stairs", pts: R(26.5, 42.4, 31.6, 47.3) },   /* v patře jsou u severní stěny */
        { name: "218", pts: R(36.4, 15, 41.8, 20.1) },
        { name: "217", pts: R(41.8, 15, 48, 20.1) },
        { name: "psycholožka", label: "psych.", pts: R(48, 11.1, 53.3, 20.1) },
        { name: "P208", pts: R(12.4, 42.4, 18.1, 52.1) },
        { name: "P209", pts: R(18.1, 42.4, 26.5, 47.3) },
        { name: "FF-P", pts: R(44.1, 42.4, 49.9, 52.1) }
      ]
    }
  };

  /* Místnosti (bez chodeb a schodů) z půdorysu */
  function planRooms(bk, f) {
    return ((ROOM_PLANS[bk] || {})[f] || []).filter(function (r) { return !r.type; });
  }

  /* ---------- Kde místnost leží (budova + patro, 0 = přízemí) ---------- */
  function floorFromName(n) {
    if (/přízemí/.test(n)) return 0;
    var m = n.match(/(\d)\.\s*patr/);
    return m ? Number(m[1]) : 0;
  }

  function placeRoom(name) {
    var n = name.toLowerCase().trim();
    /* nejdřív podle nakresleného půdorysu – ten je přesnější než odhad podle názvu */
    for (var bk in ROOM_PLANS) {
      for (var fl in ROOM_PLANS[bk]) {
        if (planRooms(bk, fl).some(function (r) { return r.name.toLowerCase() === n; })) return { b: bk, f: Number(fl) };
      }
    }
    if (/školka/.test(n)) return { b: "skolka", f: 0 };
    if (n === "koridor") return { b: "koridor", f: 0 };
    if (/^tv\b|^tv\d|^tv-|\btv$/.test(n)) return { b: "telocvicna", f: 0 };
    if (/věž/.test(n)) return { b: "vez", f: floorFromName(n) };
    if (/^\d{3}v$/.test(n)) return { b: "vez", f: Number(n.charAt(0)) };   /* 204V = věž, 2. patro */
    if (/hlavní/.test(n)) return { b: "hlavni", f: floorFromName(n) };
    if (/^\d{3}$/.test(n)) return { b: "hlavni", f: Number(n.charAt(0)) }; /* 217 = hlavní, 2. patro */
    if (/^(vestibul|recepce|sekretariát)$/.test(n)) return { b: "hlavni", f: 0 };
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
    /* místnosti z nákresu, které v aplikaci (zatím) nejsou – i ty jde vybrat a hlásit v nich */
    BUILDINGS.forEach(function (b) {
      Object.keys(ROOM_PLANS[b.key]).forEach(function (f) {
        var list = rooms[b.key][f] = rooms[b.key][f] || [];
        planRooms(b.key, f).forEach(function (r) { if (list.indexOf(r.name) === -1) list.push(r.name); });
      });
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
    var pad = Math.max(b.box.w, b.box.h) * 0.03 + 1;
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

    /* šrafování schodů (v metrech, takže se zvětšuje s mapou) */
    var defs = '<defs><pattern id="stairsHatch" patternUnits="userSpaceOnUse" width="0.9" height="0.9">' +
      '<line x1="0" y1="0" x2="0" y2="0.9" class="hatch"></line></pattern></defs>';

    /* chodby dospod, pak schody, nahoru místnosti */
    var order = function (r) { return { void: 0, corridor: 1, stairs: 2 }[r.type] === undefined ? 3 : { void: 0, corridor: 1, stairs: 2 }[r.type]; };
    var sorted = plan.slice().sort(function (p, q) { return order(p) - order(q); });

    /* Všechny popisky v plánku mají STEJNOU velikost písma.
       Když se nápis do úzkého a vysokého místa nevejde vodorovně, otočí se svisle. */
    var S = fs * 0.8;
    function label(text, c, w, h, forceVertical) {
      var tw = text.length * S * 0.6;   /* přibližná šířka textu */
      var vertical = forceVertical || (tw > w * 0.92 && h > w && tw <= h * 0.95);
      return '<text x="' + c[0] + '" y="' + (c[1] + S * 0.35) + '" font-size="' + S + '"' +
        (vertical ? ' transform="rotate(-90 ' + c[0] + ' ' + c[1] + ')"' : "") + '>' + esc(text) + '</text>';
    }

    layer.innerHTML = defs + sorted.map(function (r) {
      /* outline: místnost = celý obrys budovy (např. koridor) */
      var pts = r.outline
        ? points(b.shape).map(function (p) { return rotate(p, b.angle, b.c); })
        : r.pts.map(function (p) { return [b.box.x + p[0], b.box.y + p[1]]; });
      var poly = pts.map(function (p) { return p.join(","); }).join(" ");
      var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
      var w = Math.max.apply(null, xs) - Math.min.apply(null, xs), h = Math.max.apply(null, ys) - Math.min.apply(null, ys);
      var c = r.labelAt
        ? [Math.min.apply(null, xs) + w * r.labelAt[0], Math.min.apply(null, ys) + h * r.labelAt[1]]
        : polyCenter(pts);

      if (r.type) {
        /* chodba / schody / část bez tohoto patra – jen pro orientaci */
        var text = r.type === "stairs" ? "schody" : r.type === "void" ? r.name : "";
        return '<g class="plan-' + r.type + '">' +
          '<polygon points="' + poly + '" vector-effect="non-scaling-stroke"' + (r.type === "stairs" ? ' fill="url(#stairsHatch)"' : "") + '></polygon>' +
          (text ? label(text, c, w, h) : "") +
        '</g>';
      }

      var n = openByRoom[r.name] ? openByRoom[r.name].length : 0;
      /* r.label = kratší popisek pro malé místnosti */
      return '<g class="plan-room' + (n ? " has-open" : "") + '" data-room="' + esc(r.name) + '" tabindex="0" role="button" ' +
          'aria-label="' + esc(r.name) + (n ? ", " + faultsText(n) : "") + '">' +
        '<polygon points="' + poly + '" vector-effect="non-scaling-stroke"></polygon>' +
        label(r.label || r.name, c, w, h, r.vertical) +
        /* počet závad pod popiskem (u svislého popisku pod jeho koncem) */
        (n ? (function () {
          var cy = c[1] + (r.vertical ? (r.label || r.name).length * S * 0.32 + S * 1.1 : S * 1.6);
          return '<g class="plan-count"><circle cx="' + c[0] + '" cy="' + cy + '" r="' + S * 0.7 + '"></circle>' +
                 '<text x="' + c[0] + '" y="' + (cy + S * 0.25) + '" font-size="' + S * 0.8 + '">' + n + '</text></g>';
        })() : "") +
      '</g>';
    }).join("");
  }

  /* Těžiště mnohoúhelníku (kam dát popisek) */
  function polyCenter(pts) {
    var a = 0, cx = 0, cy = 0;
    for (var i = 0; i < pts.length; i++) {
      var p = pts[i], q = pts[(i + 1) % pts.length];
      var k = p[0] * q[1] - q[0] * p[1];
      a += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k;
    }
    if (!a) return [pts[0][0], pts[0][1]];
    return [cx / (3 * a), cy / (3 * a)];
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
  var startParams = new URLSearchParams(window.location.search);
  var startKey = startParams.get("budova");
  if (startParams.get("patro") !== null) currentFloor = Number(startParams.get("patro")) || 0;   /* &patro=2 */
  if (startKey && byKey(startKey)) selectBuilding(startKey);
});
