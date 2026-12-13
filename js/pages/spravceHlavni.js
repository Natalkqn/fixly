/* Jmeno a pozdrav podle denni doby */
Fixly.ready(function () {
  document.getElementById("userName").textContent = Fixly.data.user.name;

  var hour = new Date().getHours();
  document.getElementById("greetingText").textContent =
    hour < 11 ? "Dobré ráno," :
    hour < 18 ? "Dobrý den," :
    "Dobrý večer,";
});

/* Prepinac svetleho a tmaveho rezimu (mesicek <-> slunicko) */
(function () {
  var btn = document.getElementById("themeToggle");
  var icon = btn.querySelector("i");

  function show(theme, animate) {
    var dark = theme === "dark";
    icon.className = "ti " + (dark ? "ti-sun" : "ti-moon");
    btn.setAttribute("aria-pressed", String(dark));
    btn.setAttribute("aria-label", dark ? "Přepnout na světlý režim" : "Přepnout na tmavý režim");
    if (animate) {
      void icon.offsetWidth;
      icon.classList.add("swap");
    }
  }

  show(Fixly.theme.get(), false);
  btn.addEventListener("click", function () {
    show(Fixly.theme.toggle(), true);
  });
})();

/* Ke zpracovani: nova a znovu otevrena hlaseni, urgentni nahore, max. 4 */
Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var rank = { vysoka: 0, stredni: 1, nizka: 2 };

  var my = data.adminStats().mine;
  document.getElementById("myCount").textContent = my ? String(my) : "";

  var items = data.reports()
    .filter(function (r) { return r.status === "nove" || (r.reopened && r.status === "reseni"); })
    .sort(function (a, b) {
      return ((b.reopened ? 1 : 0) - (a.reopened ? 1 : 0)) ||
             (rank[a.priority] - rank[b.priority]) || (new Date(b.date) - new Date(a.date));
    })
    .slice(0, 4);

  var el = document.getElementById("queue");

  if (items.length === 0) {
    el.innerHTML = '<div class="card queue-empty"><i class="ti ti-mood-happy" aria-hidden="true"></i>Všechno je zpracované. Pěkná práce!</div>';
    return;
  }

  el.innerHTML = items.map(function (r) {
    return '<a href="' + Fixly.pages.detail + '?id=' + r.id + '&from=home" class="queue-item ' + r.priority + '">' +
      '<div class="queue-main">' +
        '<div class="queue-title">' + esc(r.title) + '</div>' +
        '<div class="queue-meta">' +
          '<span><i class="ti ti-map-pin" aria-hidden="true"></i>' + esc(r.room) + '</span>' +
          '<span>' + esc(data.when(r)) + '</span>' +
          '<span class="priority-tag ' + r.priority + '"><i class="ti ti-flag" aria-hidden="true"></i>' + data.priorityLabel[r.priority] + '</span>' +
          (r.supporters ? '<span><i class="ti ti-users" aria-hidden="true"></i>+' + r.supporters + '</span>' : "") +
          (r.reopened ? '<span class="tag reopened">Znovu otevřeno</span>' : "") +
        '</div>' +
      '</div>' +
      '<i class="ti ti-chevron-right queue-arrow" aria-hidden="true"></i>' +
    '</a>';
  }).join("");
});

/* Oznameni pro skolu - nahled a uprava */
Fixly.ready(function () {
  var data = Fixly.data;
  var esc = Fixly.esc;
  var box = document.getElementById("announceBox");
  var editBtnText = document.querySelector("#editAnnounceBtn span");
  var removeBtn = document.getElementById("removeAnnounceBtn");

  var titleInput = document.getElementById("announceTitle");
  var textInput = document.getElementById("announceText");
  var titleField = document.getElementById("announceTitleField");
  var textField = document.getElementById("announceTextField");
  var count = document.getElementById("announceCount");

  var sheet = Fixly.sheet("announceSheet");

  function render() {
    var a = data.announcement();
    if (a) {
      box.innerHTML = '<div class="announce-preview">' +
        '<div class="announce-title">' + esc(a.title) + '</div>' +
        '<div class="announce-text">' + esc(a.text) + '</div>' +
      '</div>';
      editBtnText.textContent = "Upravit oznámení";
    } else {
      box.innerHTML = '<p class="announce-none">Žádné oznámení se právě nezobrazuje.</p>';
      editBtnText.textContent = "Nové oznámení";
    }
  }

  function updateCount() {
    count.textContent = textInput.value.length + " / 240";
  }

  document.getElementById("editAnnounceBtn").addEventListener("click", function () {
    var a = data.announcement();
    titleInput.value = a ? a.title : "";
    textInput.value = a ? a.text : "";
    removeBtn.style.display = a ? "" : "none";
    titleField.classList.remove("invalid");
    textField.classList.remove("invalid");
    updateCount();
    sheet.open();
  });

  titleInput.addEventListener("input", function () { titleField.classList.remove("invalid"); });
  textInput.addEventListener("input", function () { textField.classList.remove("invalid"); updateCount(); });

  document.getElementById("announceForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var title = titleInput.value.trim();
    var text = textInput.value.trim();

    titleField.classList.toggle("invalid", !title);
    textField.classList.toggle("invalid", !text);
    if (!title || !text) return;

    Fixly.after(data.saveAnnouncement(title, text), function () {
      sheet.close();
      render();
      Fixly.toast("Oznámení zveřejněno");
    });
  });

  removeBtn.addEventListener("click", function () {
    if (!confirm("Opravdu odstranit oznámení? Uživatelům zmizí z hlavní stránky.")) return;
    Fixly.after(data.removeAnnouncement(), function () {
      sheet.close();
      render();
      Fixly.toast("Oznámení odstraněno", "ti-trash");
    });
  });

  render();
});

/* Cisla se pri nacteni rozpocitaji od 0 stejnym tempem */
Fixly.ready(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var s = Fixly.data.adminStats();
  document.getElementById("statNove").dataset.count = String(s.nove);
  document.getElementById("statReseni").dataset.count = String(s.reseni);
  document.getElementById("statUrgent").dataset.count = String(s.urgent);
  document.getElementById("statHotovo").dataset.count = String(s.vyreseno);

  var counters = Array.prototype.slice.call(document.querySelectorAll(".stat-number[data-count]"))
    .map(function (el) {
      return { el: el, target: Math.max(0, Math.round(Number(el.dataset.count) || 0)), last: -1 };
    });

  if (reduceMotion) {
    counters.forEach(function (c) { c.el.textContent = String(c.target); });
    return;
  }

  var maxTarget = Math.max.apply(null, counters.map(function (c) { return c.target; }).concat(1));
  var duration = 1100;

  setTimeout(function () {
    var startTime = performance.now();

    function step(now) {
      var progress = Math.min((now - startTime) / duration, 1);
      var animated = progress * maxTarget;

      counters.forEach(function (c) {
        var value = Math.min(c.target, Math.floor(animated));
        if (value !== c.last) {
          c.el.textContent = String(value);
          c.el.classList.remove("tick");
          void c.el.offsetWidth;
          c.el.classList.add("tick");
          c.last = value;
        }
      });

      if (progress < 1) requestAnimationFrame(step);
      else counters.forEach(function (c) { c.el.textContent = String(c.target); });
    }
    requestAnimationFrame(step);
  }, 200);
});
