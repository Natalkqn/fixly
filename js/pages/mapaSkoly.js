/* =========================================================
   Fixly – Mapa školy (Obchodní akademie Valašské Meziříčí)
   Tvar budov je skutečný – obrysy z OpenStreetMap (podle leteckých
   snímků a katastru), v metrech, sever nahoře.
   Místnosti se k budovám a patrům přiřazují podle názvu (placeRoom).
   Když je něco špatně, stačí upravit funkci placeRoom níže.
   ========================================================= */
Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;

  document.getElementById("backBtn").setAttribute("href", Fixly.pages.home);

  /* ---------- Budovy (obrysy v metrech) ---------- */
  var MAP_W = 144.8, MAP_H = 165.4;
  var BUILDINGS = [
    { key: "hlavni", name: "Hlavní budova", label: [52, 129],
      shape: "76.2,118 80.1,126.9 46.7,141.5 46.4,140.8 35.2,145.7 28.8,132 27,128.1 27.8,127.7 27.9,127.9 38.3,123.5 38.2,123.3 44.9,120.5 45.6,122.1 61.6,115.1 62.7,117.4 66.2,115.8 67.1,117.9 68.6,121.3" },
    { key: "vez", name: "Věž", label: [21, 147],
      shape: "35.2,145.7 36.8,149.1 24.7,154.4 25.9,157.5 21.9,159.2 20.9,156.9 15.2,159.4 13,154.4 12.3,154.7 8.2,145.4 8.8,145.1 6,138.8 22.6,131.6 23.8,134.3 28.5,132.2 28.8,132" },
    { key: "telocvicna", name: "Tělocvična", label: [77, 107],
      shape: "68.6,121.3 67.1,117.9 66.2,115.8 57.8,97.1 79.9,87.4 80.9,89.6 82.6,93.4 85.4,92.2 97.7,120.3 80.6,127.8 80.1,126.9 76.2,118" },
    { key: "koridor", name: "Koridor", label: [104, 76],
      shape: "100.6,53.6 90.4,85.6 80.9,89.6 82.6,93.4 85.4,92.2 92.1,88.9 102.3,57.3" },
    { key: "skolka", name: "Školka", label: [113, 32],
      shape: "113.3,23.2 121.4,40.9 120.6,41.3 121.9,43.8 134.6,38 138.8,46.8 133.6,49.3 133.2,48.4 109.6,59.2 110,60 104.8,62.5 102.3,57.3 100.6,53.6 113.3,47.7 112.1,45.1 111.3,45.5 101.4,24.5 75.2,27.9 74.1,19.1 92.2,16.8 91.6,11.6 104.1,9.9 112.6,6 113.5,8 111.7,8.8 113.7,13.3 124.8,8.2 128.6,16.2" }
  ];

  /* ---------- Kde místnost leží (budova + patro, 0 = přízemí) ----------
     Odhad podle názvu; co sem nepasuje, je v „Další místa“. */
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
    return null;
  }

  function floorLabel(f) { return f === 0 ? "Přízemí" : f + ". patro"; }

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
  }

  function openCount(names) {
    return names.reduce(function (s, n) { return s + (openByRoom[n] ? openByRoom[n].length : 0); }, 0);
  }

  function buildingRooms(key) {
    var all = [];
    Object.keys(rooms[key]).forEach(function (f) { all = all.concat(rooms[key][f]); });
    return all;
  }

  /* ---------- Půdorys ---------- */
  var svg = document.getElementById("mapSvg");
  var current = null;     /* vybraná budova */
  var currentFloor = 0;

  function centroid(shape) {
    var pts = shape.split(" ").map(function (p) { return p.split(",").map(Number); });
    return [
      pts.reduce(function (s, p) { return s + p[0]; }, 0) / pts.length,
      pts.reduce(function (s, p) { return s + p[1]; }, 0) / pts.length
    ];
  }

  function renderMap() {
    svg.setAttribute("viewBox", "0 0 " + MAP_W + " " + MAP_H);
    svg.innerHTML = BUILDINGS.map(function (b) {
      var count = openCount(buildingRooms(b.key));
      var bx = b.label[0], by = b.label[1];
      return '<g class="bld' + (count ? " has-open" : "") + (current === b.key ? " active" : "") + '" data-key="' + b.key + '" ' +
          'tabindex="0" role="button" aria-pressed="' + (current === b.key) + '" ' +
          'aria-label="' + esc(b.name) + (count ? ", otevřené závady: " + count : "") + '">' +
        '<polygon points="' + b.shape + '"></polygon>' +
        '<text class="bld-label" x="' + bx + '" y="' + by + '">' + esc(b.name) + '</text>' +
        /* počet otevřených závad – malá oranžová tečka u názvu */
        (count ? '<g class="bld-badge"><circle cx="' + (bx + b.name.length * 1.15 + 3.5) + '" cy="' + (by - 1.4) + '" r="3.2"></circle>' +
                 '<text x="' + (bx + b.name.length * 1.15 + 3.5) + '" y="' + (by - 0.1) + '">' + count + '</text></g>' : "") +
      '</g>';
    }).join("");
  }

  /* Přepínač budov nad plánkem */
  function renderTabs() {
    document.getElementById("bldTabs").innerHTML = BUILDINGS.map(function (b) {
      var count = openCount(buildingRooms(b.key));
      return '<button type="button" class="tab-btn' + (current === b.key ? " active" : "") + '" role="tab" ' +
        'aria-selected="' + (current === b.key) + '" data-key="' + b.key + '">' + esc(b.name) +
        (count ? '<span class="tab-count" aria-label="otevřené závady">' + count + '</span>' : "") + '</button>';
    }).join("");
  }

  document.getElementById("bldTabs").addEventListener("click", function (e) {
    var t = e.target.closest(".tab-btn");
    if (t) selectBuilding(t.getAttribute("data-key"));
  });

  function selectBuilding(key) {
    current = key;
    var floors = Object.keys(rooms[key]).map(Number).sort(function (a, b) { return a - b; });
    if (floors.indexOf(currentFloor) === -1) currentFloor = floors.length ? floors[0] : 0;
    renderMap();
    renderTabs();
    renderPanel();
  }

  svg.addEventListener("click", function (e) {
    var g = e.target.closest(".bld");
    if (g) selectBuilding(g.getAttribute("data-key"));
  });
  svg.addEventListener("keydown", function (e) {
    var g = e.target.closest(".bld");
    if (g && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); selectBuilding(g.getAttribute("data-key")); }
  });

  /* ---------- Panel budovy: patra a místnosti ---------- */
  function faultsText(n) {
    return n === 1 ? "1 otevřená závada" : n < 5 ? n + " otevřené závady" : n + " otevřených závad";
  }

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

  function renderPanel() {
    var b = BUILDINGS.filter(function (x) { return x.key === current; })[0];
    if (!b) return;

    var count = openCount(buildingRooms(b.key));
    document.getElementById("buildingName").textContent = b.name;
    document.getElementById("buildingCount").textContent = count ? faultsText(count) : "Bez otevřených závad";
    document.getElementById("buildingCount").className = "side-count" + (count ? " bad" : "");

    var floors = Object.keys(rooms[b.key]).map(Number).sort(function (x, y) { return x - y; });
    var tabs = document.getElementById("floorTabs");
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
    var b = p && BUILDINGS.filter(function (x) { return x.key === p.b; })[0];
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
    var t = e.target.closest(".room");
    if (t) openRoom(t.getAttribute("data-room"));
  });

  /* ---------- Spuštění ---------- */
  function renderAll() {
    collect();
    renderMap();
    renderTabs();
    renderPanel();
    renderOther();
  }

  collect();
  /* Na začátku vybrat budovu s nejvíc závadami (jinak hlavní budovu) */
  var start = BUILDINGS.slice().sort(function (a, b) {
    return openCount(buildingRooms(b.key)) - openCount(buildingRooms(a.key));
  })[0];
  selectBuilding(openCount(buildingRooms(start.key)) ? start.key : "hlavni");
  renderOther();

  Fixly.onRefresh(renderAll);   /* nové závady se na mapě ukážou samy */
});
