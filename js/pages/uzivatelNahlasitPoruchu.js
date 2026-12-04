Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var OTHER = "__jine__";

  var form = document.getElementById("reportForm");
  var titleInput = document.getElementById("title");
  var roomSelect = document.getElementById("room");
  var otherRoom = document.getElementById("otherRoom");
  var categorySelect = document.getElementById("category");
  var description = document.getElementById("description");
  var fileInput = document.getElementById("photo");
  var uploadBox = document.getElementById("uploadBox");
  var preview = document.getElementById("photoPreview");
  var previewImg = document.getElementById("photoImg");
  var similarBox = document.getElementById("similarBox");
  var submitBtn = document.getElementById("submitBtn");

  var photo = null;   /* zmenšená fotka jako data URL */

  /* ---------- Režim úprav: uzivatelNahlasitPoruchu.html?edit=5 ---------- */
  var editId = Number(new URLSearchParams(window.location.search).get("edit")) || null;
  var editing = editId ? data.byId(editId) : null;
  if (editing && (!editing.mine || editing.status !== "nove")) editing = null;

  document.getElementById("backBtn").setAttribute("href",
    editing ? Fixly.pages.detail + "?id=" + editing.id : Fixly.pages.home);

  /* ---------- Místnosti a kategorie z nastavení správce ---------- */
  var rooms = data.rooms();
  roomSelect.innerHTML = '<option value="" disabled selected>Vyberte místnost…</option>' +
    rooms.map(function (r) { return '<option value="' + esc(r) + '">' + esc(r) + '</option>'; }).join("") +
    '<option value="' + OTHER + '">Jiné místo…</option>';

  /* „Ostatní" je ve výběru vždy, a to na konci */
  var categories = data.categoryList().filter(function (c) { return c.name.toLowerCase() !== "ostatní"; });
  categories.push({ name: "Ostatní", hint: "" });

  categorySelect.innerHTML = '<option value="" disabled selected>Vyberte kategorii…</option>' +
    categories.map(function (c) {
      return '<option value="' + esc(c.name) + '">' + esc(c.name) + (c.hint ? " (" + esc(c.hint) + ")" : "") + '</option>';
    }).join("");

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

  /* ---------- Chybové hlášky ---------- */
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

  /* ---------- Fotka ---------- */
  function showPhoto(src) {
    photo = src;
    previewImg.src = src || "";
    preview.classList.toggle("show", !!src);
    uploadBox.style.display = src ? "none" : "";
  }

  fileInput.addEventListener("change", function () {
    var file = fileInput.files[0];
    clearError("photoGroup");
    if (!file) return;
    Fixly.compressImage(file, 1200, function (url, err) {
      fileInput.value = "";
      if (!url) {
        setError("photoGroup", err === "type" ? "Vyberte prosím obrázek (JPG nebo PNG)." : "Fotku se nepodařilo načíst, zkuste jinou.");
        return;
      }
      showPhoto(url);
    });
  });

  document.getElementById("photoRemove").addEventListener("click", function () { showPhoto(null); });

  /* ---------- „Mám to taky" – nabídne podobná otevřená hlášení ---------- */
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

  /* ---------- Předvyplnění při úpravě ---------- */
  if (editing) {
    document.title = "Fixly - Upravit hlášení";
    document.getElementById("pageTitle").textContent = "Upravit hlášení";
    document.getElementById("submitText").textContent = "Uložit změny";
    document.getElementById("successTitle").textContent = "Změny byly uloženy";

    titleInput.value = editing.title;
    if (rooms.indexOf(editing.room) !== -1) {
      roomSelect.value = editing.room;
    } else {
      roomSelect.value = OTHER;
      otherRoom.hidden = false;
      otherRoom.value = editing.room;
    }
    if (!categorySelect.querySelector('option[value="' + CSS.escape(editing.category) + '"]')) {
      categorySelect.insertAdjacentHTML("beforeend", '<option value="' + esc(editing.category) + '">' + esc(editing.category) + '</option>');
    }
    categorySelect.value = editing.category;
    description.value = editing.description || "";
    showPhoto(editing.photo || null);
  }

  /* ---------- Odeslání ---------- */
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var valid = true;
    var title = titleInput.value.trim();
    var room = selectedRoom();

    if (!title) { setError("titleGroup", "Napište prosím, co je potřeba opravit."); valid = false; }
    else if (title.length < 4) { setError("titleGroup", "Popište závadu alespoň pár slovy."); valid = false; }

    if (!roomSelect.value) { setError("roomGroup", "Vyberte prosím místnost."); valid = false; }
    else if (!room) { setError("roomGroup", "Napište prosím, kde se závada nachází."); valid = false; }

    if (!categorySelect.value) { setError("categoryGroup", "Vyberte prosím kategorii."); valid = false; }

    if (!valid) {
      var first = form.querySelector(".form-group.invalid .field-control");
      if (first) first.focus();
      return;
    }

    submitBtn.disabled = true;   /* ať se hlášení neodešle dvakrát */

    var values = {
      title: title,
      room: room,
      category: categorySelect.value,
      description: description.value.trim(),
      photo: photo
    };

    var result = editing ? data.editOwnReport(editing.id, values) : data.addReport(values);

    Fixly.after(result, function (ok) {
      if (!ok) {
        submitBtn.disabled = false;
        Fixly.toast("Nepodařilo se uložit. Zkuste fotku odebrat a odeslat znovu.", "ti-alert-triangle");
        return;
      }

      document.getElementById("successOverlay").classList.add("active");

      setTimeout(function () {
        window.location.href = editing ? Fixly.pages.detail + "?id=" + editing.id : Fixly.pages.list;
      }, 1500);
    }, function () { submitBtn.disabled = false; });
  });
});
