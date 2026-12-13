Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var reports = data.reports();

  function usage(field, value) {
    return reports.filter(function (r) { return r[field] === value; }).length;
  }

  function same(a, b) { return a.trim().toLowerCase() === b.trim().toLowerCase(); }

  /* ---------- Mistnosti (po budovach a patrech) ---------- */
  var roomList = document.getElementById("roomList");
  var roomInput = document.getElementById("roomInput");
  var roomBuilding = document.getElementById("roomBuilding");
  var roomFloor = document.getElementById("roomFloor");
  var BUILDINGS = Fixly.BUILDINGS.slice();

  function allRooms() {
    return data.roomList ? data.roomList() : data.rooms().map(function (r) {
      return { label: r, name: r, building: "", floor: "" };
    });
  }

  function cmp(a, b) { return a.localeCompare(b, "cs", { numeric: true }); }

  function renderBuildingSelect() {
    var keep = roomBuilding.value;
    var names = BUILDINGS.slice();
    allRooms().forEach(function (r) { if (r.building && names.indexOf(r.building) === -1) names.push(r.building); });
    roomBuilding.innerHTML = '<option value="">Bez budovy</option>' +
      names.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + '</option>'; }).join("");
    roomBuilding.value = keep;
    renderFloorOptions();
  }

  function renderFloorOptions() {
    var b = roomBuilding.value;
    roomFloor.disabled = !b;
    if (!b) roomFloor.value = "";
    var floors = ((Fixly.BUILDING_FLOORS || {})[b] || []).slice();
    allRooms().forEach(function (r) { if (r.building === b && r.floor && floors.indexOf(r.floor) === -1) floors.push(r.floor); });
    document.getElementById("floorOptions").innerHTML = floors.sort(Fixly.compareFloors).map(function (f) {
      return '<option value="' + esc(f) + '">';
    }).join("");
  }

  roomBuilding.addEventListener("change", renderFloorOptions);

  /* Ktere skupiny jsou rozbalene (zustanou i po pridani nebo smazani) */
  var openGroups = {};
  roomList.addEventListener("toggle", function (e) {
    var d = e.target;
    if (d.tagName === "DETAILS") openGroups[d.getAttribute("data-key")] = d.open;
  }, true);

  function roomItem(it) {
    var used = usage("room", it.r.label);
    return '<div class="item">' +
      '<i class="ti ti-door" aria-hidden="true"></i>' +
      '<div class="item-main"><div class="item-name">' + esc(it.r.name) + '</div></div>' +
      (used ? '<span class="item-used">' + used + '× nahlášeno</span>' : "") +
      '<button type="button" class="btn-del" data-index="' + it.i + '" aria-label="Smazat místnost ' + esc(it.r.label) + '"><i class="ti ti-trash" aria-hidden="true"></i></button>' +
    '</div>';
  }

  function group(key, cls, icon, title, count, inner) {
    return '<details class="room-group ' + cls + '" data-key="' + esc(key) + '"' + (openGroups[key] ? " open" : "") + '>' +
      '<summary><i class="ti ' + icon + '" aria-hidden="true"></i><span class="group-name">' + esc(title) + '</span>' +
        '<span class="count">' + count + '</span><i class="ti ti-chevron-down group-arrow" aria-hidden="true"></i></summary>' +
      '<div class="group-body">' + inner + '</div></details>';
  }

  function renderRooms() {
    var rooms = allRooms();
    document.getElementById("roomCount").textContent = rooms.length;
    var FLOORS = Fixly.BUILDING_FLOORS || {};

    /* budovy: pevne poradi, pak dalsi z databaze */
    var buildings = BUILDINGS.slice();
    rooms.forEach(function (r) { if (r.building && buildings.indexOf(r.building) === -1) buildings.push(r.building); });

    function buildingInner(b) {
      var floors = (FLOORS[b] || []).slice();
      rooms.forEach(function (r) { if (r.building === b && floors.indexOf(r.floor || "") === -1) floors.push(r.floor || ""); });
      floors.sort(Fixly.compareFloors);
      if (!floors.length) floors = [""];
      return floors.map(function (f) {
        var items = [];
        rooms.forEach(function (r, i) { if (r.building === b && (r.floor || "") === f) items.push({ r: r, i: i }); });
        items.sort(function (x, y) { return cmp(x.r.name, y.r.name); });
        var key = b + "|" + f;
        var body = (items.length ? items.map(roomItem).join("") : '<p class="group-empty">Zatím tu nejsou žádné místnosti.</p>') +
          '<form class="floor-add" data-building="' + esc(b) + '" data-floor="' + esc(f) + '" novalidate>' +
            '<input type="text" class="field-control" maxlength="50" placeholder="Nová místnost" aria-label="Nová místnost – ' + esc(b + ", " + (f || "bez patra")) + '">' +
            '<button type="submit" class="btn-add"><i class="ti ti-plus" aria-hidden="true"></i>Přidat</button>' +
          '</form>';
        /* budova bez pater (Ostatni) -> mistnosti rovnou, bez skupiny patra */
        if (!f && floors.length === 1) return body;
        return group(key, "floor-group", "ti-stairs", f || "Bez patra", items.length, body);
      }).join("");
    }
    function countIn(b) { return rooms.filter(function (r) { return r.building === b; }).length; }
    var ICONS = { "OA": "ti-school", "VOŠ": "ti-building", "Školka": "ti-horse-toy", "Věž": "ti-building-castle", "Hlavní budova": "ti-building-community", "Ostatní": "ti-dots" };

    /* skola (OA, VOS) -> budova -> patro; VOS je sama budovou, takze rovnou patra */
    var html = Fixly.SCHOOLS.map(function (sch) {
      var total = sch.buildings.reduce(function (n, b) { return n + countIn(b); }, 0);
      var inner = sch.buildings.length === 1
        ? buildingInner(sch.buildings[0])
        : sch.buildings.map(function (b) {
            return group(b, "building-group part-group", ICONS[b] || "ti-building", b, countIn(b), buildingInner(b));
          }).join("");
      var key = sch.buildings.length === 1 ? sch.buildings[0] : "skola|" + sch.name;
      return group(key, "building-group", ICONS[sch.name] || "ti-building", sch.name, total, inner);
    }).join("");

    /* budovy z databaze, ktere nejsou v OA ani VOS */
    html += buildings.filter(function (b) { return !Fixly.schoolOf(b); }).map(function (b) {
      return group(b, "building-group", "ti-building", b, countIn(b), buildingInner(b));
    }).join("");

    var loose = [];
    rooms.forEach(function (r, i) { if (!r.building) loose.push({ r: r, i: i }); });
    if (loose.length) {
      loose.sort(function (x, y) { return cmp(x.r.name, y.r.name); });
      html += group("nezarazene", "building-group", "ti-dots", "Nezařazené místnosti", loose.length, loose.map(roomItem).join(""));
    }
    roomList.innerHTML = html;
  }

  function addRoom(name, building, floor, done) {
    var rooms = allRooms();
    if (rooms.some(function (r) { return same(r.name, name) && r.building === building && same(r.floor, floor); })) {
      Fixly.toast("Tato místnost už v seznamu je", "ti-alert-triangle");
      return;
    }
    if (building) {
      openGroups[building] = true;
      openGroups[building + "|" + floor] = true;
      if (Fixly.schoolOf(building)) openGroups["skola|" + Fixly.schoolOf(building)] = true;
    }
    Fixly.after(data.addRoom(name, building, floor), function () {
      renderRooms();
      renderBuildingSelect();
      Fixly.toast("Místnost přidána");
      if (done) done();
    });
  }

  /* Pridani mistnosti primo v patre */
  roomList.addEventListener("submit", function (e) {
    var f = e.target.closest(".floor-add");
    if (!f) return;
    e.preventDefault();
    var input = f.querySelector("input");
    var name = input.value.trim();
    if (!name) { input.focus(); return; }
    addRoom(name, f.getAttribute("data-building"), f.getAttribute("data-floor"));
  });

  roomList.addEventListener("click", function (e) {
    var btn = e.target.closest(".btn-del");
    if (!btn) return;
    var rooms = allRooms();
    if (rooms.length <= 1) { Fixly.toast("Musí zůstat alespoň jedna místnost", "ti-alert-triangle"); return; }
    var name = rooms[Number(btn.getAttribute("data-index"))].label;
    if (!confirm("Smazat místnost „" + name + "“?")) return;
    Fixly.after(data.removeRoom(name), function () {
      renderRooms();
      Fixly.toast("Místnost smazána", "ti-trash");
    });
  });

  /* Pridani jinam (jina budova, nove patro, bez budovy) */
  document.getElementById("roomForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = roomInput.value.trim();
    if (!name) { roomInput.focus(); return; }
    var building = roomBuilding.value;
    addRoom(name, building, building ? roomFloor.value.trim() : "", function () { roomInput.value = ""; });
  });

  /* ---------- Kategorie ---------- */
  var catList = document.getElementById("catList");
  var catInput = document.getElementById("catInput");
  var catHint = document.getElementById("catHint");

  function renderCats() {
    var cats = data.categoryList();
    document.getElementById("catCount").textContent = cats.length;
    catList.innerHTML = cats.map(function (c, i) {
      var used = usage("category", c.name);
      return '<div class="item">' +
        '<i class="ti ti-category" aria-hidden="true"></i>' +
        '<div class="item-main"><div class="item-name">' + esc(c.name) + '</div>' +
          (c.hint ? '<div class="item-hint">' + esc(c.hint) + '</div>' : "") + '</div>' +
        (used ? '<span class="item-used">' + used + '×</span>' : "") +
        '<button type="button" class="btn-del" data-index="' + i + '" aria-label="Smazat kategorii ' + esc(c.name) + '"><i class="ti ti-trash" aria-hidden="true"></i></button>' +
      '</div>';
    }).join("");
  }

  catList.addEventListener("click", function (e) {
    var btn = e.target.closest(".btn-del");
    if (!btn) return;
    var cats = data.categoryList();
    if (cats.length <= 1) { Fixly.toast("Musí zůstat alespoň jedna kategorie", "ti-alert-triangle"); return; }
    var cat = cats[Number(btn.getAttribute("data-index"))];
    if (!confirm("Smazat kategorii „" + cat.name + "“?")) return;
    Fixly.after(data.removeCategory(cat.name), function () {
      renderCats();
      Fixly.toast("Kategorie smazána", "ti-trash");
    });
  });

  document.getElementById("catForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = catInput.value.trim();
    if (!name) { catInput.focus(); return; }
    var cats = data.categoryList();
    if (cats.some(function (c) { return same(c.name, name); })) {
      Fixly.toast("Tato kategorie už v seznamu je", "ti-alert-triangle");
      return;
    }
    Fixly.after(data.addCategory(name, catHint.value.trim()), function () {
      catInput.value = "";
      catHint.value = "";
      renderCats();
      Fixly.toast("Kategorie přidána");
    });
  });

  renderBuildingSelect();
  renderRooms();
  renderCats();
});
