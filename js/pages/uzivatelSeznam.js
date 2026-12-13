Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;

  var tabMy = document.getElementById("tabMy");
  var tabAll = document.getElementById("tabAll");
  var chips = document.querySelectorAll(".filters .filter-chip");   /* štítky stavu nad seznamem */
  var rank = { vysoka: 0, stredni: 1, nizka: 2 };
  var listEl = document.getElementById("reportList");
  var emptyState = document.getElementById("emptyState");

  var modal = document.getElementById("filterModal");
  var openBtn = document.getElementById("openFilterBtn");
  var closeBtn = document.getElementById("closeFilterBtn");
  var sortOptions = document.querySelectorAll(".sort-option");

  var currentTab = "my";
  var currentFilter = "all";
  var currentSort = "newest";
  var query = "";

  /* Odkaz z hlavní stránky: uzivatelSeznam.html?stav=aktivni */
  var wanted = new URLSearchParams(window.location.search).get("stav");
  if (wanted && document.querySelector('.filters .filter-chip[data-filter="' + wanted + '"]')) {
    currentFilter = wanted;
    chips.forEach(function (c) {
      c.classList.toggle("active", c.getAttribute("data-filter") === wanted);
    });
  }

  /* „Moje" = hlášení, která jsem nahlásil/a, nebo u nich mám „Mám to taky" */
  function isMine(r) { return r.mine || r.meToo; }

  function statusOk(r) {
    if (currentFilter === "all") return true;
    if (currentFilter === "aktivni") return data.isOpen(r);
    return r.status === currentFilter;
  }

  var searchInput = document.getElementById("searchInput");
  var searchTimer = null;
  searchInput.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      query = searchInput.value.trim().toLowerCase();
      render();
    }, 150);
  });

  function render() {
    /* Sloučená cizí hlášení nezobrazujeme – žijí dál jako hlavní hlášení */
    var all = data.reports().filter(function (r) { return r.mine || r.status !== "slouceno"; });

    /* Počty u záložek */
    var myCount = all.filter(isMine).length;
    tabMy.textContent = "Moje hlášení (" + myCount + ")";
    tabAll.textContent = "Všechna ve škole (" + all.length + ")";

    var visible = all.filter(function (r) {
      var ownerOk = currentTab === "all" || isMine(r);
      var textOk = !query || (r.title + " " + r.room + " " + r.category).toLowerCase().indexOf(query) !== -1;
      return ownerOk && statusOk(r) && textOk && priorityFilter.matches(r) && placeFilter.matches(r);
    });

    visible.sort(function (a, b) {
      if (currentSort === "oldest") return new Date(a.date) - new Date(b.date);
      if (currentSort === "room") return a.room.localeCompare(b.room, "cs");
      if (currentSort === "priority") return (rank[a.priority] - rank[b.priority]) || (new Date(b.date) - new Date(a.date));
      return new Date(b.date) - new Date(a.date);
    });

    listEl.innerHTML = visible.map(function (r) {
      var tags = [];
      if (r.meToo) tags.push('<span class="tag metoo"><i class="ti ti-hand-finger" aria-hidden="true"></i>Mám to taky</span>');
      else if (r.supporters) tags.push('<span class="tag metoo"><i class="ti ti-users" aria-hidden="true"></i>+' + r.supporters + '</span>');
      if (r.mine && r.status === "vyreseno" && !r.confirmed) tags.push('<span class="tag planned"><i class="ti ti-help-circle" aria-hidden="true"></i>Potvrďte opravu</span>');
      if (r.reopened) tags.push('<span class="tag reopened"><i class="ti ti-refresh" aria-hidden="true"></i>Znovu otevřeno</span>');

      return '<a href="' + Fixly.pages.detail + '?id=' + r.id + '" class="report-item status-' + r.status + '">' +
        '<div class="report-header">' +
          '<span class="report-title">' + esc(r.title) + '</span>' +
          '<span class="status-badge ' + r.status + '">' + data.statusLabel[r.status] + '</span>' +
        '</div>' +
        '<div class="report-meta">' +
          '<span class="report-location"><i class="ti ti-map-pin" aria-hidden="true"></i> ' + esc(r.room) + '</span>' +
          '<span class="report-side">' +
            '<span class="priority-tag ' + r.priority + '"><i class="ti ti-flag" aria-hidden="true"></i>' + data.priorityLabel[r.priority] + '</span>' +
            '<span>' + esc(data.when(r)) + '</span>' +
          '</span>' +
        '</div>' +
        (tags.length ? '<div class="report-tags">' + tags.join("") + '</div>' : "") +
      '</a>';
    }).join("");

    emptyState.style.display = visible.length === 0 ? "block" : "none";
  }

  function setTab(tab) {
    currentTab = tab;
    tabMy.classList.toggle("active", tab === "my");
    tabAll.classList.toggle("active", tab === "all");
    tabMy.setAttribute("aria-selected", String(tab === "my"));
    tabAll.setAttribute("aria-selected", String(tab === "all"));
    render();
  }

  tabMy.addEventListener("click", function () { setTab("my"); });
  tabAll.addEventListener("click", function () { setTab("all"); });

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      chips.forEach(function (c) { c.classList.remove("active"); });
      chip.classList.add("active");
      currentFilter = chip.getAttribute("data-filter");
      render();
    });
  });

  function openModal() { modal.classList.add("open"); }
  function closeModal() { modal.classList.remove("open"); }

  openBtn.addEventListener("click", openModal);
  closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", function (e) { if (e.target === modal) closeModal(); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeModal(); });

  sortOptions.forEach(function (opt) {
    opt.addEventListener("click", function () {
      sortOptions.forEach(function (o) { o.classList.remove("active"); });
      opt.classList.add("active");
      currentSort = opt.getAttribute("data-sort");
      render();
      closeModal();
    });
  });

  function filtersChanged() {
    openBtn.classList.toggle("active", priorityFilter.active() || placeFilter.active());
    render();
  }
  var priorityFilter = Fixly.priorityFilter(document.getElementById("priorityFilter"), filtersChanged);
  var placeFilter = Fixly.placeFilter(document.getElementById("placeFilter"), filtersChanged);

  render();
  Fixly.onRefresh(render);   /* změny stavů se ukážou samy */
});
