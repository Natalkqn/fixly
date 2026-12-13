Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var params = new URLSearchParams(window.location.search);

  /* Tlacitko Zpet podle toho, odkud uzivatel prisel */
  var from = params.get("from");
  document.getElementById("backBtn").setAttribute("href",
    from === "oznameni" ? Fixly.pages.notifications :
    from === "home" ? Fixly.pages.home :
    Fixly.pages.list);

  var report = data.byId(params.get("id"));

  if (!report) {
    document.getElementById("detailContent").style.display = "none";
    document.getElementById("notFound").style.display = "block";
    return;
  }

  document.title = "Fixly - " + report.title;

  /* ---------- Karta zavady ---------- */
  function renderCard() {
    var card = document.getElementById("detailCard");
    card.className = "card detail-card " + report.status;
    document.getElementById("reportTitle").textContent = report.title;

    var badge = document.getElementById("reportStatusBadge");
    badge.className = "status-badge " + report.status;
    badge.textContent = data.statusLabel[report.status];

    document.getElementById("reportRoom").textContent = Fixly.roomText(report);
    document.getElementById("reportCategory").textContent = report.category;
    document.getElementById("reportPriority").textContent =
      "Priorita: " + (data.priorityLabel[report.priority] || data.priorityLabel.stredni).toLowerCase();
    document.getElementById("reportDate").textContent =
      data.when(report) + (report.mine ? "" : " · " + report.author);

    var desc = document.getElementById("reportDescription");
    desc.textContent = report.description || "";
    desc.style.display = report.description ? "" : "none";

    Fixly.renderPhotos(document.getElementById("photoBox"), report.photos || (report.photo ? [report.photo] : []));

    var tags = [];
    if (report.supporters) {
      tags.push('<span class="tag metoo"><i class="ti ti-users" aria-hidden="true"></i>Stejný problém: ' + data.people(report.supporters) + ' navíc</span>');
    }
    if (report.reopened) tags.push('<span class="tag reopened"><i class="ti ti-refresh" aria-hidden="true"></i>Znovu otevřeno</span>');
    document.getElementById("reportTags").innerHTML = tags.join("");
  }

  /* ---------- Sloucene hlaseni ---------- */
  function renderMerged() {
    var box = document.getElementById("mergedBox");
    if (report.status !== "slouceno") { box.innerHTML = ""; return; }
    var target = data.byId(report.mergedInto);
    box.innerHTML = '<div class="card merged-banner"><i class="ti ti-git-merge" aria-hidden="true"></i>' +
      '<p>Stejnou závadu nahlásil už někdo jiný, proto správce hlášení sloučil.' +
      (target ? ' Stav opravy sledujte u hlášení <a href="' + Fixly.pages.detail + '?id=' + target.id + '">' + esc(target.title) + '</a>.' : '') +
      '</p></div>';
  }

  /* ---------- Prubeh opravy ---------- */
  function step(state, icon, label, date) {
    return '<li class="step ' + state + '"' + (state === "current" ? ' aria-current="step"' : "") + '>' +
      '<div class="step-dot"><i class="ti ' + icon + '" aria-hidden="true"></i></div>' +
      '<div class="step-label">' + label + '</div>' +
      (date ? '<div class="step-date">' + esc(date) + '</div>' : "") +
    '</li>';
  }

  function historyDate(textPart) {
    var hits = data.history(report.id).filter(function (h) { return h.text.indexOf(textPart) !== -1; });
    return hits.length ? data.when(hits[hits.length - 1]) : "";
  }

  function renderProgress() {
    var card = document.getElementById("progressCard");
    if (report.status === "slouceno") { card.style.display = "none"; return; }
    card.style.display = "";

    var s = report.status;
    var html = step("done", "ti-flag", "Nahlášeno", data.when(report));

    if (s === "nove") html += step("todo", "ti-tools", "V řešení", "");
    else html += step(s === "reseni" ? "current" : "done", "ti-tools", "V řešení", historyDate("V řešení"));

    if (s === "zamitnuto") html += step("rejected", "ti-x", "Zamítnuto", historyDate("Zamítnuté"));
    else if (s === "vyreseno") html += step("done", "ti-check", "Vyřešeno", data.when({ date: report.resolvedAt || report.date }));
    else html += step("todo", "ti-check", "Vyřešeno", "");

    document.getElementById("stepper").innerHTML = html;

    var info = [];
    info.push('<div class="info-row"><i class="ti ti-user-check" aria-hidden="true"></i>' +
      '<span class="info-label">Řeší:</span> <strong>' + (report.assignedTo ? esc(report.assignedTo) : "zatím nikdo") + '</strong></div>');

    if (report.plannedDate && data.isOpen(report)) {
      info.push('<div class="info-row"><i class="ti ti-calendar-event" aria-hidden="true"></i>' +
        '<span class="info-label">Plánovaná oprava:</span> <strong>' + esc(data.formatDay(report.plannedDate)) + '</strong>' +
        (data.isOverdue(report) ? ' <span class="tag overdue">po termínu</span>' : "") + '</div>');
    }
    if (s === "nove") {
      info.push('<div class="info-row"><i class="ti ti-hourglass" aria-hidden="true"></i>' +
        '<span class="info-label">Čeká, až si hlášení převezme správce.</span></div>');
    }
    document.getElementById("progressInfo").innerHTML = info.join("");
  }

  /* ---------- Potvrzeni opravy ---------- */
  function renderConfirm() {
    var box = document.getElementById("confirmBox");
    if (!report.mine || report.status !== "vyreseno") { box.innerHTML = ""; return; }

    if (report.confirmed) {
      box.innerHTML = '<div class="card"><p class="confirmed-note"><i class="ti ti-circle-check" aria-hidden="true"></i>Potvrdili jste, že je opraveno. Děkujeme!</p></div>';
      return;
    }

    box.innerHTML = '<section class="card confirm-card" aria-labelledby="confirmTitle">' +
      '<i class="ti ti-tool confirm-icon" aria-hidden="true"></i>' +
      '<h3 id="confirmTitle">Opravdu to funguje?</h3>' +
      '<p>Správce označil závadu jako vyřešenou. Potvrďte prosím, že je vše v pořádku.</p>' +
      '<div class="btn-row">' +
        '<button type="button" class="btn-outline danger" data-confirm="no"><i class="ti ti-thumb-down" aria-hidden="true"></i>Nefunguje</button>' +
        '<button type="button" class="btn-main success" data-confirm="yes"><i class="ti ti-thumb-up" aria-hidden="true"></i>Funguje</button>' +
      '</div></section>';
  }

  var reopenSheet = Fixly.sheet("reopenSheet");

  document.getElementById("confirmBox").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-confirm]");
    if (!btn) return;
    if (btn.getAttribute("data-confirm") === "yes") {
      btn.disabled = true;
      Fixly.after(data.confirmRepair(report.id, true), function (updated) {
        if (!updated) return;
        report = updated;
        renderAll();
        Fixly.toast("Děkujeme za potvrzení!");
      }, function () { btn.disabled = false; });
    } else {
      reopenSheet.open();
    }
  });

  var reopenForm = document.getElementById("reopenForm");
  reopenForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var textInput = document.getElementById("reopenText");
    var text = textInput.value.trim();
    var btn = reopenForm.querySelector('[type="submit"]');
    btn.disabled = true;
    Fixly.after(data.confirmRepair(report.id, false, text), function (updated) {
      if (!updated) return;
      report = updated;
      textInput.value = "";
      reopenSheet.close();
      renderAll();
      Fixly.toast("Hlášení bylo znovu otevřeno", "ti-refresh");
    }).then(function () { btn.disabled = false; });
  });

  /* ---------- Akce: upravit / stahnout / mam to taky ---------- */
  function renderActions() {
    var box = document.getElementById("actionsBox");

    if (report.mine && report.status === "nove") {
      box.innerHTML = '<div class="btn-row">' +
        '<button type="button" class="btn-outline danger" data-action="withdraw"><i class="ti ti-x" aria-hidden="true"></i>Zrušit poruchu</button>' +
        '<a class="btn-outline" href="' + Fixly.pages.report + '?edit=' + report.id + '"><i class="ti ti-pencil" aria-hidden="true"></i>Upravit</a>' +
      '</div>';
    } else if (!report.mine && data.isOpen(report)) {
      box.innerHTML = report.meToo
        ? '<button type="button" class="btn-outline" data-action="unmetoo"><i class="ti ti-check" aria-hidden="true"></i>Máte to taky · zrušit</button>' +
          '<p class="metoo-text">O průběhu opravy vás budeme informovat.</p>'
        : '<button type="button" class="btn-main" data-action="metoo"><i class="ti ti-hand-finger" aria-hidden="true"></i>Mám to taky</button>' +
          '<p class="metoo-text">Dejte správci vědět, že vám závada taky vadí.</p>';
    } else {
      box.innerHTML = "";
    }
  }

  document.getElementById("actionsBox").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var action = btn.getAttribute("data-action");

    if (action === "withdraw") {
      if (!confirm("Opravdu zrušit tuto poruchu? Tuto akci nelze vrátit.")) return;
      btn.disabled = true;
      Fixly.after(data.withdrawReport(report.id), function (ok) {
        if (!ok) { btn.disabled = false; return; }
        Fixly.toast("Porucha byla zrušena", "ti-x");
        setTimeout(function () { window.location.href = Fixly.pages.list; }, 900);
      }, function () { btn.disabled = false; });
    } else if (action === "metoo" || action === "unmetoo") {
      btn.disabled = true;
      var result = action === "metoo" ? data.addMeToo(report.id) : data.removeMeToo(report.id);
      Fixly.after(result, function () {
        report = data.byId(report.id);
        renderAll();
        if (action === "metoo") Fixly.toast("Přidáno – budeme vás informovat o opravě");
      }, function () { btn.disabled = false; });
    }
  });

  /* ---------- Komentare ---------- */
  var listEl = document.getElementById("commentsList");

  function renderComments() {
    var comments = data.comments(report.id);

    if (comments.length === 0) {
      listEl.innerHTML = '<p class="comments-empty">Zatím tu nejsou žádné komentáře.</p>';
      return;
    }

    listEl.innerHTML = comments.map(function (c) {
      var author = c.mine ? "Vy" : (c.author || "Školník");
      return '<div class="comment-bubble' + (c.mine ? " mine" : "") + '">' +
        '<div class="comment-header">' +
          '<span class="comment-author">' + esc(author) + '</span>' +
          '<span class="comment-time">' + esc(c.when || data.when(c)) + '</span>' +
        '</div>' +
        '<p class="comment-text">' + esc(c.text) + '</p>' +
      '</div>';
    }).join("");
  }

  var form = document.getElementById("commentForm");
  var input = document.getElementById("commentInput");
  var fit = Fixly.autosize(input);

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) { input.focus(); return; }

    /* Komentar je videt hned, na server jde na pozadi */
    var result = data.addComment(report.id, text);
    input.value = "";
    fit();
    renderComments();
    listEl.scrollTop = listEl.scrollHeight;

    Fixly.after(result, renderComments, function () {
      /* nepovedlo se -> text zpatky do policka, at se da poslat znovu */
      if (!input.value) { input.value = text; fit(); }
      renderComments();
    });
  });

  function renderAll() {
    renderMerged();
    renderCard();
    renderProgress();
    renderConfirm();
    renderActions();
    renderComments();
    form.style.display = report.status === "slouceno" ? "none" : "";
  }

  renderAll();

  /* Zive aktualizace - novy komentar nebo zmena stavu se ukaze bez obnoveni stranky
     (rozepsany komentar v policku zustane) */
  Fixly.onRefresh(function () {
    var fresh = data.byId(report.id);
    if (!fresh) { window.location.href = Fixly.pages.list; return; }   /* hlaseni mezitim zmizelo */
    var stick = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 40;
    report = fresh;
    renderAll();
    if (stick) listEl.scrollTop = listEl.scrollHeight;
  });
});
