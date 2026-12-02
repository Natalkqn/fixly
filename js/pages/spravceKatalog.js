(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var reports = data.reports();

  function usage(field, value) {
    return reports.filter(function (r) { return r[field] === value; }).length;
  }

  function same(a, b) { return a.trim().toLowerCase() === b.trim().toLowerCase(); }

  /* ---------- Místnosti ---------- */
  var roomList = document.getElementById("roomList");
  var roomInput = document.getElementById("roomInput");

  function renderRooms() {
    var rooms = data.rooms();
    document.getElementById("roomCount").textContent = rooms.length;
    roomList.innerHTML = rooms.map(function (r, i) {
      var used = usage("room", r);
      return '<div class="item">' +
        '<i class="ti ti-door" aria-hidden="true"></i>' +
        '<div class="item-main"><div class="item-name">' + esc(r) + '</div></div>' +
        (used ? '<span class="item-used">' + used + '× nahlášeno</span>' : "") +
        '<button type="button" class="btn-del" data-index="' + i + '" aria-label="Smazat místnost ' + esc(r) + '"><i class="ti ti-trash" aria-hidden="true"></i></button>' +
      '</div>';
    }).join("");
  }

  roomList.addEventListener("click", function (e) {
    var btn = e.target.closest(".btn-del");
    if (!btn) return;
    var rooms = data.rooms();
    if (rooms.length <= 1) { Fixly.toast("Musí zůstat alespoň jedna místnost", "ti-alert-triangle"); return; }
    var name = rooms[Number(btn.getAttribute("data-index"))];
    if (!confirm("Smazat místnost „" + name + "“?")) return;
    rooms.splice(Number(btn.getAttribute("data-index")), 1);
    data.saveRooms(rooms);
    renderRooms();
    Fixly.toast("Místnost smazána", "ti-trash");
  });

  document.getElementById("roomForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = roomInput.value.trim();
    if (!name) { roomInput.focus(); return; }
    var rooms = data.rooms();
    if (rooms.some(function (r) { return same(r, name); })) {
      Fixly.toast("Tato místnost už v seznamu je", "ti-alert-triangle");
      return;
    }
    rooms.push(name);
    rooms.sort(function (a, b) { return a.localeCompare(b, "cs", { numeric: true }); });
    data.saveRooms(rooms);
    roomInput.value = "";
    renderRooms();
    Fixly.toast("Místnost přidána");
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
    cats.splice(Number(btn.getAttribute("data-index")), 1);
    data.saveCategories(cats);
    renderCats();
    Fixly.toast("Kategorie smazána", "ti-trash");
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
    /* „Ostatní" necháme vždy na konci */
    var otherIdx = cats.findIndex(function (c) { return same(c.name, "Ostatní"); });
    var item = { name: name, hint: catHint.value.trim() };
    if (otherIdx === -1) cats.push(item); else cats.splice(otherIdx, 0, item);
    data.saveCategories(cats);
    catInput.value = "";
    catHint.value = "";
    renderCats();
    Fixly.toast("Kategorie přidána");
  });

  renderRooms();
  renderCats();
})();
