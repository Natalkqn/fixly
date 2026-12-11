Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var reports = data.reports();

  function usage(field, value) {
    return reports.filter(function (r) { return r[field] === value; }).length;
  }

  function same(a, b) { return a.trim().toLowerCase() === b.trim().toLowerCase(); }

  /* ---------- Místnosti (po budovách a patrech) ---------- */
  var roomList = document.getElementById("roomList");
  var roomInput = document.getElementById("roomInput");
  var roomBuilding = document.getElementById("roomBuilding");
  var roomFloor = document.getElementById("roomFloor");
  var BUILDINGS = ["Hlavní budova", "VOŠ", "Školka"];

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
    var floors = [];
    allRooms().forEach(function (r) { if (r.building === b && r.floor && floors.indexOf(r.floor) === -1) floors.push(r.floor); });
    document.getElementById("floorOptions").innerHTML = floors.sort(cmp).map(function (f) {
      return '<option value="' + esc(f) + '">';
    }).join("");
  }

  roomBuilding.addEventListener("change", renderFloorOptions);

  function renderRooms() {
    var rooms = allRooms();
    document.getElementById("roomCount").textContent = rooms.length;

    /* skupiny: budova · patro (nezařazené na konci) */
    var groups = {};
    var order = [];
    rooms.forEach(function (r, i) {
      var key = r.building ? r.building + (r.floor ? " · " + r.floor : "") : "Nezařazené místnosti";
      if (!groups[key]) { groups[key] = []; order.push({ key: key, b: r.building, f: r.floor }); }
      groups[key].push({ r: r, i: i });
    });
    order.sort(function (x, y) {
      var bx = x.b ? BUILDINGS.indexOf(x.b) : 99, by = y.b ? BUILDINGS.indexOf(y.b) : 99;
      if (bx === -1) bx = 50;
      if (by === -1) by = 50;
      return bx - by || cmp(x.b || "", y.b || "") || cmp(x.f || "", y.f || "");
    });

    roomList.innerHTML = order.map(function (g) {
      return '<div class="room-group-title"><i class="ti ' + (g.b ? "ti-building" : "ti-dots") + '" aria-hidden="true"></i>' + esc(g.key) +
          '<span class="count">' + groups[g.key].length + '</span></div>' +
        groups[g.key].sort(function (x, y) { return cmp(x.r.name, y.r.name); }).map(function (it) {
          var used = usage("room", it.r.label);
          return '<div class="item">' +
            '<i class="ti ti-door" aria-hidden="true"></i>' +
            '<div class="item-main"><div class="item-name">' + esc(it.r.name) + '</div></div>' +
            (used ? '<span class="item-used">' + used + '× nahlášeno</span>' : "") +
            '<button type="button" class="btn-del" data-index="' + it.i + '" aria-label="Smazat místnost ' + esc(it.r.label) + '"><i class="ti ti-trash" aria-hidden="true"></i></button>' +
          '</div>';
        }).join("");
    }).join("");
  }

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

  document.getElementById("roomForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = roomInput.value.trim();
    if (!name) { roomInput.focus(); return; }
    var building = roomBuilding.value;
    var floor = building ? roomFloor.value.trim() : "";
    var rooms = allRooms();
    if (rooms.some(function (r) { return same(r.name, name) && r.building === building && same(r.floor, floor); })) {
      Fixly.toast("Tato místnost už v seznamu je", "ti-alert-triangle");
      return;
    }
    Fixly.after(data.addRoom(name, building, floor), function () {
      roomInput.value = "";
      renderRooms();
      renderBuildingSelect();
      Fixly.toast("Místnost přidána");
    });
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
