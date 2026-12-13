Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var rank = { vysoka: 0, stredni: 1, nizka: 2 };

  var FILTERS = [
    ["all", "Vše"],
    ["nove", "Nové"],
    ["reseni", "V řešení"],
    ["moje", "Moje úkoly"],
    ["urgent", "Urgentní"],
    ["overdue", "Po termínu"],
    ["vyreseno", "Vyřešené"],
    ["zamitnuto", "Zamítnuté"]
  ];

  var me = data.user.name;

  function matchStatus(r, f) {
    if (f === "all") return true;
    if (f === "urgent") return r.priority === "vysoka" && data.isOpen(r);
    if (f === "moje") return r.assignedTo === me && data.isOpen(r);
    if (f === "overdue") return data.isOverdue(r);
    return r.status === f;
  }

  var listEl = document.getElementById("reportList");
  var emptyState = document.getElementById("emptyState");
  var resultInfo = document.getElementById("resultInfo");
  var chipsEl = document.getElementById("statusChips");
  var catChipsEl = document.getElementById("catChips");
  var searchInput = document.getElementById("searchInput");
  var filterBtn = document.getElementById("openFilterBtn");

  var currentFilter = "all";
  var currentSort = "newest";
  var currentCat = "all";
  var placeFilter = null;      /* budova a patro - vytvori se niz */
  var priorityFilter = null;   /* priorita - vytvori se niz */
  var query = "";

  /* Odkaz z hlavni stranky: spravceSeznam.html?stav=nove */
  var wanted = new URLSearchParams(window.location.search).get("stav");
  if (wanted && FILTERS.some(function (f) { return f[0] === wanted; })) currentFilter = wanted;

  function renderChips(all) {
    chipsEl.innerHTML = FILTERS.map(function (f) {
      var n = all.filter(function (r) { return matchStatus(r, f[0]); }).length;
      return '<button type="button" class="filter-chip' + (f[0] === currentFilter ? " active" : "") +
             '" data-filter="' + f[0] + '" aria-pressed="' + (f[0] === currentFilter) + '">' +
             f[1] + ' <span class="count">' + n + '</span></button>';
    }).join("");
  }

  function renderCats() {
    var cats = ["all"].concat(data.categories());
    catChipsEl.innerHTML = cats.map(function (c) {
      return '<button type="button" class="filter-chip' + (c === currentCat ? " active" : "") +
             '" data-cat="' + esc(c) + '">' + (c === "all" ? "Všechny" : esc(c)) + '</button>';
    }).join("");
    filterBtn.classList.toggle("active", currentCat !== "all" ||
      (placeFilter && placeFilter.active()) || (priorityFilter && priorityFilter.active()));
  }

  function render() {
    /* Sloucena hlaseni se nezobrazuji - jsou pripojena k hlavnimu hlaseni */
    var all = data.reports().filter(function (r) { return r.status !== "slouceno"; });
    renderChips(all);

    var q = query.toLowerCase();
    var visible = all.filter(function (r) {
      if (!matchStatus(r, currentFilter)) return false;
      if (currentCat !== "all" && r.category !== currentCat) return false;
      if (!priorityFilter.matches(r)) return false;
      if (!placeFilter.matches(r)) return false;
      if (q && (r.title + " " + r.room + " " + r.author + " " + r.category).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });

    visible.sort(function (a, b) {
      if (currentSort === "oldest") return new Date(a.date) - new Date(b.date);
      if (currentSort === "room") return a.room.localeCompare(b.room, "cs");
      if (currentSort === "priority") return (rank[a.priority] - rank[b.priority]) || (new Date(b.date) - new Date(a.date));
      return new Date(b.date) - new Date(a.date);
    });

    resultInfo.textContent = "Zobrazeno: " + visible.length + " z " + all.length;

    listEl.innerHTML = visible.map(function (r) {
      var closed = r.status === "vyreseno" || r.status === "zamitnuto";
      var assignee = r.assignedTo
        ? '<span class="assignee"><i class="ti ti-user-check" aria-hidden="true"></i>' + esc(r.assignedTo) + (r.assignedTo === me ? " (vy)" : "") + '</span>'
        : (closed ? '<span class="assignee">Nepřiřazeno</span>'
                  : '<span class="assignee none"><i class="ti ti-user-question" aria-hidden="true"></i>Nepřiřazeno</span>');

      var tags = [];
      if (r.supporters) tags.push('<span class="tag metoo"><i class="ti ti-users" aria-hidden="true"></i>+' + r.supporters + '</span>');
      if (r.reopened) tags.push('<span class="tag reopened"><i class="ti ti-refresh" aria-hidden="true"></i>Znovu otevřeno</span>');
      if (data.isOverdue(r)) tags.push('<span class="tag overdue"><i class="ti ti-alarm" aria-hidden="true"></i>Po termínu</span>');
      else if (r.plannedDate && data.isOpen(r)) tags.push('<span class="tag planned"><i class="ti ti-calendar-event" aria-hidden="true"></i>' + esc(data.formatDay(r.plannedDate)) + '</span>');
      if (r.photo || r.hasPhoto) tags.push('<span class="tag metoo"><i class="ti ti-photo" aria-hidden="true"></i>Fotka</span>');

      return '<a href="' + Fixly.pages.detail + '?id=' + r.id + '" class="report-item status-' + r.status + '">' +
        '<div class="report-header">' +
          '<span class="report-title">' + esc(r.title) + '</span>' +
          '<span class="status-badge ' + r.status + '">' + data.statusLabel[r.status] + '</span>' +
        '</div>' +
        '<div class="report-meta">' +
          '<span><i class="ti ti-map-pin" aria-hidden="true"></i><span class="ellipsis">' + esc(r.room) + '</span></span>' +
          '<span><i class="ti ti-user" aria-hidden="true"></i><span class="ellipsis">' + esc(r.author) + '</span></span>' +
          '<span class="date">' + esc(data.when(r)) + '</span>' +
        '</div>' +
        (tags.length ? '<div class="report-tags">' + tags.join("") + '</div>' : "") +
        '<div class="report-foot">' +
          assignee +
          '<span class="priority-tag ' + r.priority + '"><i class="ti ti-flag" aria-hidden="true"></i>' + data.priorityLabel[r.priority] + '</span>' +
        '</div>' +
      '</a>';
    }).join("");

    emptyState.style.display = visible.length === 0 ? "block" : "none";
    resultInfo.style.display = visible.length === 0 ? "none" : "block";
  }

  chipsEl.addEventListener("click", function (e) {
    var chip = e.target.closest(".filter-chip");
    if (!chip) return;
    currentFilter = chip.getAttribute("data-filter");
    render();
  });

  var searchTimer = null;
  searchInput.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      query = searchInput.value.trim();
      render();
    }, 150);
  });

  /* Panel s razenim a kategoriemi */
  var sheet = Fixly.sheet("filterSheet");
  filterBtn.addEventListener("click", sheet.open);

  document.querySelectorAll(".sort-option").forEach(function (opt) {
    opt.addEventListener("click", function () {
      document.querySelectorAll(".sort-option").forEach(function (o) { o.classList.remove("active"); });
      opt.classList.add("active");
      currentSort = opt.getAttribute("data-sort");
      render();
      sheet.close();
    });
  });

  catChipsEl.addEventListener("click", function (e) {
    var chip = e.target.closest(".filter-chip");
    if (!chip) return;
    currentCat = chip.getAttribute("data-cat");
    renderCats();
    render();
    sheet.close();
  });

  priorityFilter = Fixly.priorityFilter(document.getElementById("priorityFilter"), function () { renderCats(); render(); });
  placeFilter = Fixly.placeFilter(document.getElementById("placeFilter"), function () { renderCats(); render(); });

  renderCats();
  render();
  Fixly.onRefresh(function () { renderCats(); render(); });   /* nove hlaseni se objevi samo */
});
