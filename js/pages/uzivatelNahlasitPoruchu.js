Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var OTHER = "__jine__";

  var form = document.getElementById("reportForm");
  var titleInput = document.getElementById("title");
  var roomSelect = document.getElementById("room");
  var floorSelect = document.getElementById("floor");
  var buildingPicker = document.getElementById("buildingPicker");
  var otherRoom = document.getElementById("otherRoom");
  var categorySelect = document.getElementById("category");
  var description = document.getElementById("description");
  var fileInput = document.getElementById("photo");
  var uploadBox = document.getElementById("uploadBox");
  var photoGrid = document.getElementById("photoGrid");
  var similarBox = document.getElementById("similarBox");
  var submitBtn = document.getElementById("submitBtn");

  /* ---------- Priorita (nepovinna, vychozi stredni) ---------- */
  var priority = "stredni";
  var priorityBtns = document.querySelectorAll(".priority-btn");
  function setPriority(p) {
    priority = p;
    priorityBtns.forEach(function (b) {
      var on = b.getAttribute("data-priority") === p;
      b.classList.toggle("active", on);
      b.setAttribute("aria-checked", String(on));
    });
  }
  priorityBtns.forEach(function (b) {
    b.addEventListener("click", function () { setPriority(b.getAttribute("data-priority")); });
  });

  var MAX_PHOTOS = 5;
  var photos = [];   /* zmensene fotky jako data URL */

  /* ---------- Rezim uprav: uzivatelNahlasitPoruchu.html?edit=5 ---------- */
  var editId = Number(new URLSearchParams(window.location.search).get("edit")) || null;
  var editing = editId ? data.byId(editId) : null;
  if (editing && (!editing.mine || editing.status !== "nove")) editing = null;

  document.getElementById("backBtn").setAttribute("href",
    editing ? Fixly.pages.detail + "?id=" + editing.id : Fixly.pages.home);

  /* ---------- Mistnosti: skola (OA / VOS) -> budova -> patro -> mistnost ---------- */
  var BUILDINGS = Fixly.BUILDINGS.slice();
  var roomList = data.roomList ? data.roomList() : data.rooms().map(function (r) {
    return { label: r, name: r, building: "", floor: "" };
  });

  roomList.forEach(function (r) {
    if (r.building && BUILDINGS.indexOf(r.building) === -1) BUILDINGS.push(r.building);
  });
  var building = "";
  var school = "";

  function byName(a, b) { return a.name.localeCompare(b.name, "cs", { numeric: true }); }

  /* Budova, ktera jeste nema zarazene mistnosti, zatim nabizi ty nezarazene */
  function roomsIn(b) {
    var own = roomList.filter(function (r) { return r.building === b; });
    return own.length ? own : roomList.filter(function (r) { return !r.building; });
  }

  function floorsIn(b) {
    var floors = [];
    roomsIn(b).forEach(function (r) { if (r.floor && floors.indexOf(r.floor) === -1) floors.push(r.floor); });
    return floors.sort(function (x, y) { return x.localeCompare(y, "cs", { numeric: true }); });
  }

  function fillRooms(list, placeholder) {
    var keep = roomSelect.value;
    roomSelect.innerHTML = '<option value="" disabled selected>' + placeholder + '</option>' +
      list.slice().sort(byName).map(function (r) {
        return '<option value="' + esc(r.label) + '">' + esc(r.name) + '</option>';
      }).join("") +
      '<option value="' + OTHER + '">Jiné místo…</option>';
    if (keep === OTHER) roomSelect.value = OTHER;
  }

  var ICONS = { "OA": "ti-school", "VOŠ": "ti-building", "Školka": "ti-horse-toy", "Hlavní budova": "ti-building-community", "Pavilon": "ti-building-pavilion", "Ostatní": "ti-dots" };

  function pickBtn(kind, value, on, label) {
    return '<button type="button" class="building-btn' + (on ? " active" : "") + '" role="radio" aria-checked="' + on +
      '" data-' + kind + '="' + esc(value) + '"><i class="ti ' + (ICONS[value] || "ti-building") +
      '" aria-hidden="true"></i>' + esc(label || value) + '</button>';
  }

  function renderBuildings() {
    var html = '<div class="pick-row schools" role="radiogroup" aria-label="Škola">' +
      Fixly.SCHOOLS.map(function (s) { return pickBtn("school", s.name, s.name === school); }).join("") + '</div>';
    var current = Fixly.SCHOOLS.filter(function (s) { return s.name === school; })[0];
    if (current && current.buildings.length > 1) {
      /* budovy OA v ramecku pod tlacitkem OA, at je videt, ze k OA patri */
      var col = Fixly.SCHOOLS.indexOf(current);
      html += '<div class="parts-box" style="--arrow-col:' + col + '">' +
        '<div class="parts-title"><i class="ti ti-corner-down-right" aria-hidden="true"></i>Budovy ' + esc(school) + '</div>' +
        '<div class="pick-row parts" role="radiogroup" aria-label="Budova ' + esc(school) + '">' +
        current.buildings.map(function (b) { return pickBtn("building", b, b === building); }).join("") + '</div></div>';
    }
    buildingPicker.innerHTML = html;
  }

  function selectSchool(s) {
    var sch = Fixly.SCHOOLS.filter(function (x) { return x.name === s; })[0];
    if (sch && sch.buildings.length === 1) { selectBuilding(sch.buildings[0]); return; }
    school = s;
    building = "";
    renderBuildings();
    floorSelect.hidden = true;
    fillRooms([], "Nejdřív vyberte budovu " + s);
  }

  function selectBuilding(b, floor) {
    building = b;
    school = Fixly.schoolOf(b) || "OA";
    renderBuildings();
    var floors = floorsIn(b);
    floorSelect.hidden = floors.length === 0;
    if (floors.length) {
      floorSelect.innerHTML = '<option value="" disabled selected>Vyberte patro…</option>' +
        floors.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + '</option>'; }).join("");
      if (floor) floorSelect.value = floor;
      selectFloor(floorSelect.value);
    } else {
      fillRooms(roomsIn(b), "Vyberte místnost…");
    }
  }

  function selectFloor(floor) {
    if (!floor) { fillRooms([], "Nejdřív vyberte patro"); return; }
    fillRooms(roomsIn(building).filter(function (r) { return r.floor === floor; }), "Vyberte místnost…");
  }

  /* Nastavi budovu, patro i mistnost podle nazvu (uprava hlaseni, odkaz s ?mistnost=) */
  function selectRoomLabel(label) {
    var r = roomList.filter(function (x) { return x.label === label; })[0] ||
            roomList.filter(function (x) { return x.name === label; })[0];
    if (r) {
      selectBuilding(r.building || "Hlavní budova", r.floor);
      roomSelect.value = r.label;
      return true;
    }
    return false;
  }

  function selectedRoomId() {
    var r = roomList.filter(function (x) { return x.label === roomSelect.value; })[0];
    return r && r.id ? r.id : null;
  }

  renderBuildings();
  fillRooms([], "Nejdřív vyberte OA nebo VOŠ");

  buildingPicker.addEventListener("click", function (e) {
    var btn = e.target.closest(".building-btn");
    if (!btn) return;
    if (btn.hasAttribute("data-school")) selectSchool(btn.getAttribute("data-school"));
    else selectBuilding(btn.getAttribute("data-building"));
    clearError("roomGroup");
    showSimilar();
  });

  floorSelect.addEventListener("change", function () {
    selectFloor(floorSelect.value);
    clearError("roomGroup");
    showSimilar();
  });

  /* "Ostatni" je ve vyberu vzdy, a to na konci */
  var categories = data.categoryList().filter(function (c) { return c.name.toLowerCase() !== "ostatní"; });
  categories.push({ name: "Ostatní", hint: "" });

  categorySelect.innerHTML = '<option value="" disabled selected>Vyberte kategorii…</option>' +
    categories.map(function (c) {
      return '<option value="' + esc(c.name) + '">' + esc(c.name) + (c.hint ? " (" + esc(c.hint) + ")" : "") + '</option>';
    }).join("");

  /* uzivatelNahlasitPoruchu.html?mistnost=217 -> mistnost je predvyplnena */
  var presetRoom = new URLSearchParams(window.location.search).get("mistnost");
  if (presetRoom && !editing) {
    if (!selectRoomLabel(presetRoom)) {
      roomSelect.value = OTHER;
      otherRoom.hidden = false;
      otherRoom.value = presetRoom;
    }
  }

  function selectedRoom() {
    return roomSelect.value === OTHER ? otherRoom.value.trim() : roomSelect.value;
  }

  roomSelect.addEventListener("change", function () {
    var other = roomSelect.value === OTHER;
    otherRoom.hidden = !other;
    if (other) otherRoom.focus();
    clearError("roomGroup");
    showSimilar();
  });

  /* ---------- Chybove hlasky ---------- */
  function setError(groupId, message) {
    var g = document.getElementById(groupId);
    g.classList.add("invalid");
    g.querySelector(".error-msg span").textContent = message;
  }

  function clearError(groupId) {
    document.getElementById(groupId).classList.remove("invalid");
  }

  titleInput.addEventListener("input", function () { clearError("titleGroup"); });
  otherRoom.addEventListener("input", function () { clearError("roomGroup"); });
  categorySelect.addEventListener("change", function () { clearError("categoryGroup"); showSimilar(); });

  /* ---------- Fotky (az 5) ---------- */
  function renderPhotos() {
    photoGrid.innerHTML = photos.map(function (src, i) {
      return '<div class="photo-thumb">' +
        '<button type="button" class="photo-thumb-img" data-open="' + i + '" aria-label="Zobrazit fotku ' + (i + 1) + '">' +
          '<img src="' + esc(src) + '" alt="">' +
        '</button>' +
        '<button type="button" class="photo-thumb-remove" data-remove="' + i + '" aria-label="Odebrat fotku ' + (i + 1) + '">' +
          '<i class="ti ti-x" aria-hidden="true"></i>' +
        '</button>' +
      '</div>';
    }).join("");
    photoGrid.classList.toggle("show", photos.length > 0);

    var full = photos.length >= MAX_PHOTOS;
    uploadBox.style.display = full ? "none" : "";
    document.getElementById("uploadText").textContent = photos.length ? "Přidat další fotku" : "Vyfotit nebo přiložit fotky";
    document.getElementById("uploadSubtext").textContent = photos.length
      ? "Ještě můžete přidat " + (MAX_PHOTOS - photos.length) + " z " + MAX_PHOTOS
      : "JPG nebo PNG, nejvýš " + MAX_PHOTOS + " fotek – před odesláním je zmenšíme";
  }

  photoGrid.addEventListener("click", function (e) {
    var remove = e.target.closest("[data-remove]");
    if (remove) {
      photos.splice(Number(remove.getAttribute("data-remove")), 1);
      renderPhotos();
      return;
    }
    var open = e.target.closest("[data-open]");
    if (open) Fixly.lightbox(photos, Number(open.getAttribute("data-open")), function (i) {
      return photoGrid.querySelector('[data-open="' + i + '"] img');
    });
  });

  fileInput.addEventListener("change", function () {
    var files = Array.prototype.slice.call(fileInput.files || []);
    fileInput.value = "";
    clearError("photoGroup");
    if (!files.length) return;

    var free = MAX_PHOTOS - photos.length;
    if (files.length > free) {
      setError("photoGroup", "Přiložit jde nejvýš " + MAX_PHOTOS + " fotek, přidali jsme jen prvních " + free + ".");
      files = files.slice(0, free);
    }

    /* Zmensujeme jednu po druhe, at se telefon nezadycha */
    (function next() {
      var file = files.shift();
      if (!file) { renderPhotos(); return; }
      Fixly.compressImage(file, 1200, function (url, err) {
        if (url) photos.push(url);
        else setError("photoGroup", err === "type" ? "Vyberte prosím obrázek (JPG nebo PNG)." : "Některou fotku se nepodařilo načíst, zkuste jinou.");
        renderPhotos();
        next();
      });
    })();
  });

  /* ---------- "Mam to taky" - nabidne podobna otevrena hlaseni ---------- */
  var simTimer = null;

  function showSimilar() {
    if (editing) return;
    var room = roomSelect.value === OTHER ? "" : roomSelect.value;
    var list = data.findSimilar(room, titleInput.value, categorySelect.value);

    if (list.length === 0) {
      similarBox.classList.remove("show");
      similarBox.innerHTML = "";
      return;
    }

    similarBox.innerHTML =
      '<div class="similar-head"><i class="ti ti-users" aria-hidden="true"></i>Nebylo to už nahlášeno?</div>' +
      '<p class="similar-sub">Pokud jde o stejnou závadu, stačí kliknout na „Mám to taky“. Správce uvidí, kolika lidem vadí.</p>' +
      list.map(function (r) {
        var others = r.supporters ? " · +" + r.supporters + " další" : "";
        return '<div class="similar-item">' +
          '<div class="similar-info">' +
            '<a class="similar-title" href="' + Fixly.pages.detail + '?id=' + r.id + '">' + esc(r.title) + '</a>' +
            '<div class="similar-meta">' + esc(r.room) + ' · ' + data.statusLabel[r.status] + others + '</div>' +
          '</div>' +
          (r.meToo
            ? '<span class="tag metoo"><i class="ti ti-check" aria-hidden="true"></i>Přidáno</span>'
            : '<button type="button" class="btn-metoo" data-id="' + r.id + '"><i class="ti ti-hand-finger" aria-hidden="true"></i>Mám to taky</button>') +
        '</div>';
      }).join("");
    similarBox.classList.add("show");
  }

  titleInput.addEventListener("input", function () {
    clearTimeout(simTimer);
    simTimer = setTimeout(showSimilar, 300);
  });

  similarBox.addEventListener("click", function (e) {
    var btn = e.target.closest(".btn-metoo");
    if (!btn) return;
    var id = Number(btn.getAttribute("data-id"));
    btn.disabled = true;
    Fixly.after(data.addMeToo(id), function () {
      Fixly.toast("Přidáno – budeme vás informovat o opravě");
      setTimeout(function () { window.location.href = Fixly.pages.detail + "?id=" + id; }, 900);
    }, function () { btn.disabled = false; });
  });

  /* ---------- Predvyplneni pri uprave ---------- */
  if (editing) {
    document.title = "Fixly - Upravit hlášení";
    document.getElementById("pageTitle").textContent = "Upravit hlášení";
    document.getElementById("submitText").textContent = "Uložit změny";
    document.getElementById("successTitle").textContent = "Změny byly uloženy";

    titleInput.value = editing.title;
    setPriority(editing.priority || "stredni");
    if (!selectRoomLabel(editing.room)) {
      roomSelect.value = OTHER;
      otherRoom.hidden = false;
      otherRoom.value = editing.room;
    }
    if (!categorySelect.querySelector('option[value="' + CSS.escape(editing.category) + '"]')) {
      categorySelect.insertAdjacentHTML("beforeend", '<option value="' + esc(editing.category) + '">' + esc(editing.category) + '</option>');
    }
    categorySelect.value = editing.category;
    description.value = editing.description || "";
    photos = (editing.photos || (editing.photo ? [editing.photo] : [])).slice(0, MAX_PHOTOS);
  }
  renderPhotos();

  /* ---------- Odeslani ---------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var valid = true;
    var title = titleInput.value.trim();
    var room = selectedRoom();

    if (!title) { setError("titleGroup", "Napište prosím, co je potřeba opravit."); valid = false; }
    else if (title.length < 4) { setError("titleGroup", "Popište závadu alespoň pár slovy."); valid = false; }

    if (!roomSelect.value) {
      setError("roomGroup", !school ? "Vyberte prosím OA nebo VOŠ a místnost."
        : !building ? "Vyberte prosím budovu a místnost."
        : (!floorSelect.hidden && !floorSelect.value) ? "Vyberte prosím patro a místnost."
        : "Vyberte prosím místnost.");
      valid = false;
    }
    else if (!room) { setError("roomGroup", "Napište prosím, kde se závada nachází."); valid = false; }

    if (!categorySelect.value) { setError("categoryGroup", "Vyberte prosím kategorii."); valid = false; }

    if (!valid) {
      var first = form.querySelector(".form-group.invalid .field-control");
      if (first) first.focus();
      return;
    }

    submitBtn.disabled = true;   /* at se hlaseni neodesle dvakrat */

    var values = {
      title: title,
      room: room,
      roomId: roomSelect.value === OTHER ? null : selectedRoomId(),
      priority: priority,
      category: categorySelect.value,
      description: description.value.trim(),
      photos: photos.slice()
    };

    var result = editing ? data.editOwnReport(editing.id, values) : data.addReport(values);

    Fixly.after(result, function (ok) {
      if (!ok) {
        submitBtn.disabled = false;
        Fixly.toast("Nepodařilo se uložit. Zkuste některou fotku odebrat a odeslat znovu.", "ti-alert-triangle");
        return;
      }

      document.getElementById("successOverlay").classList.add("active");

      setTimeout(function () {
        window.location.href = editing ? Fixly.pages.detail + "?id=" + editing.id : Fixly.pages.list;
      }, 1500);
    }, function () { submitBtn.disabled = false; });
  });
});
