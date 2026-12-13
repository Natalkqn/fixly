Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var params = new URLSearchParams(window.location.search);

  /* Tlacitko Zpet podle toho, odkud spravce prisel */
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
  document.getElementById("reportId").textContent = "#" + report.id;

  var card = document.getElementById("detailCard");
  var badge = document.getElementById("reportStatusBadge");
  var statusBtns = document.querySelectorAll("#statusChoices .choice");
  var priorityBtns = document.querySelectorAll("#priorityChoices .choice");
  var assignSelect = document.getElementById("assignSelect");
  var plannedInput = document.getElementById("plannedInput");

  /* Moznosti prirazeni (spravci + externi firma) */
  var people = data.assignees();
  if (report.assignedTo && people.indexOf(report.assignedTo) === -1) people.push(report.assignedTo);

  assignSelect.innerHTML = '<option value="">Nepřiřazeno</option>' + people.map(function (p) {
    return '<option value="' + esc(p) + '">' + esc(p) + (data.isMe(p) ? " (vy)" : "") + '</option>';
  }).join("");

  /* ---------- Karta zavady ---------- */
  function renderCard() {
    card.className = "card detail-card " + report.status;
    badge.className = "status-badge " + report.status;
    badge.textContent = data.statusLabel[report.status];

    document.getElementById("reportTitle").textContent = report.title;
    document.getElementById("reportRoom").textContent = Fixly.roomText(report);
    document.getElementById("reportCategory").textContent = report.category;
    document.getElementById("reportAuthor").textContent = report.author;
    document.getElementById("reportDate").textContent = data.when(report);

    var desc = document.getElementById("reportDescription");
    desc.textContent = report.description || "";
    desc.style.display = report.description ? "" : "none";

    Fixly.renderPhotos(document.getElementById("photoBox"), report.photos || (report.photo ? [report.photo] : []));

    var tags = [];
    if (report.supporters) tags.push('<span class="tag metoo"><i class="ti ti-users" aria-hidden="true"></i>Stejný problém: ' + data.people(report.supporters) + ' navíc</span>');
    if (report.reopened) tags.push('<span class="tag reopened"><i class="ti ti-refresh" aria-hidden="true"></i>Znovu otevřeno nahlašovatelem</span>');
    if (data.isOverdue(report)) tags.push('<span class="tag overdue"><i class="ti ti-alarm" aria-hidden="true"></i>Po termínu</span>');
    if (report.status === "vyreseno") {
      tags.push(report.confirmed
        ? '<span class="tag planned"><i class="ti ti-thumb-up" aria-hidden="true"></i>Nahlašovatel potvrdil opravu</span>'
        : '<span class="tag metoo"><i class="ti ti-hourglass" aria-hidden="true"></i>Čeká na potvrzení nahlašovatele</span>');
    }
    document.getElementById("reportTags").innerHTML = tags.join("");

    /* Banner u slouceneho hlaseni */
    var target = report.mergedInto ? data.byId(report.mergedInto) : null;
    document.getElementById("bannerBox").innerHTML = target
      ? '<div class="card banner"><i class="ti ti-git-merge" aria-hidden="true"></i><p>Hlášení bylo sloučeno s <a href="' +
        Fixly.pages.detail + '?id=' + target.id + '">#' + target.id + ' ' + esc(target.title) + '</a>.</p></div>'
      : "";
    document.getElementById("manageCard").style.display = report.status === "slouceno" ? "none" : "";
  }

  /* ---------- Stav, priorita, prirazeni, termin ---------- */
  function renderState() {
    statusBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-status") === report.status));
    });
    priorityBtns.forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-priority") === report.priority));
    });
    assignSelect.value = report.assignedTo || "";
    plannedInput.value = report.plannedDate || "";
    document.getElementById("plannedClear").hidden = !report.plannedDate;
    document.getElementById("mergeBtn").hidden = !data.isOpen(report);

    var merged = data.mergedFrom(report.id);
    document.getElementById("mergedList").innerHTML = merged.length
      ? '<i class="ti ti-git-merge" aria-hidden="true"></i> Připojená hlášení: ' + merged.map(function (m) {
          return '<a href="' + Fixly.pages.detail + '?id=' + m.id + '">#' + m.id + '</a> (' + esc(m.author) + ')';
        }).join(", ")
      : "";
  }

  function renderHistory() {
    document.getElementById("timeline").innerHTML = data.history(report.id).map(function (h) {
      return '<li><div class="tl-text">' + esc(h.text) + '</div>' +
             '<div class="tl-time">' + esc(data.when(h)) + '</div></li>';
    }).join("");
  }

  function apply(patch, message) {
    Fixly.after(data.updateReport(report.id, patch), function (updated) {
      if (!updated) return;
      report = updated;
      renderCard();
      renderState();
      renderHistory();
      if (message) Fixly.toast(message);
    }, renderState);   /* nepovedlo se -> prepinace zpet na skutecny stav */
  }

  statusBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var status = b.getAttribute("data-status");
      if (status === report.status) return;
      if (status === "zamitnuto" &&
          !confirm("Opravdu zamítnout toto hlášení? Nahlašovatel dostane upozornění.")) return;

      var patch = { status: status };
      /* Kdyz spravce zacne resit neprirazene hlaseni, priradi se jemu */
      if (status === "reseni" && !report.assignedTo) patch.assignedTo = data.user.name;

      apply(patch, "Stav: " + data.statusLabel[status]);
    });
  });

  priorityBtns.forEach(function (b) {
    b.addEventListener("click", function () {
      var p = b.getAttribute("data-priority");
      if (p !== report.priority) apply({ priority: p }, "Priorita: " + data.priorityLabel[p]);
    });
  });

  assignSelect.addEventListener("change", function () {
    var who = assignSelect.value || null;
    apply({ assignedTo: who }, who ? "Přiřazeno: " + who : "Přiřazení zrušeno");
  });

  plannedInput.addEventListener("change", function () {
    var day = plannedInput.value || null;
    apply({ plannedDate: day }, day ? "Termín: " + data.formatDay(day) : "Termín zrušen");
  });

  document.getElementById("plannedClear").addEventListener("click", function () {
    apply({ plannedDate: null }, "Termín zrušen");
  });

  /* ---------- Slouceni duplicit ---------- */
  var mergeSheet = Fixly.sheet("mergeSheet");
  var mergeList = document.getElementById("mergeList");

  document.getElementById("mergeBtn").addEventListener("click", function () {
    var rank = function (r) { return (r.room === report.room ? 2 : 0) + (r.category === report.category ? 1 : 0); };
    var candidates = data.reports().filter(function (r) {
      return r.id !== report.id && data.isOpen(r);
    }).sort(function (a, b) { return rank(b) - rank(a) || new Date(a.date) - new Date(b.date); });

    mergeList.innerHTML = candidates.length ? candidates.map(function (r) {
      return '<button type="button" class="merge-option" data-id="' + r.id + '">' +
        '<div class="merge-title">#' + r.id + ' ' + esc(r.title) + '</div>' +
        '<div class="merge-meta"><span>' + esc(r.room) + '</span><span>' + esc(data.when(r)) + '</span>' +
          (r.room === report.room ? '<span class="tag metoo">stejná místnost</span>' : "") +
        '</div></button>';
    }).join("") : '<p class="sheet-note">Žádné jiné otevřené hlášení k sloučení.</p>';

    mergeSheet.open();
  });

  mergeList.addEventListener("click", function (e) {
    var opt = e.target.closest(".merge-option");
    if (!opt) return;
    var targetId = Number(opt.getAttribute("data-id"));
    if (!confirm("Sloučit hlášení #" + report.id + " do hlášení #" + targetId + "?")) return;
    Fixly.after(data.merge(report.id, targetId), function () {
      mergeSheet.close();
      Fixly.toast("Hlášení sloučeno");
      setTimeout(function () { window.location.href = Fixly.pages.detail + "?id=" + targetId; }, 800);
    });
  });

  /* ---------- Interni poznamky ---------- */
  var notesList = document.getElementById("notesList");
  var noteInput = document.getElementById("noteInput");
  var fitNote = Fixly.autosize(noteInput);

  function renderNotes() {
    var notes = data.notes(report.id);
    notesList.innerHTML = notes.length ? notes.map(function (n) {
      return '<div class="note"><div class="note-text">' + esc(n.text) + '</div>' +
             '<div class="note-meta">' + esc(n.author) + ' · ' + esc(data.when(n)) + '</div></div>';
    }).join("") : '<p class="notes-empty">Zatím žádné poznámky. Sem si můžete psát věci, které nahlašovatel nemá vidět.</p>';
  }

  var noteForm = document.getElementById("noteForm");
  noteForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = noteInput.value.trim();
    if (!text) { noteInput.focus(); return; }
    var btn = noteForm.querySelector('[type="submit"]');
    btn.disabled = true;   /* at se poznamka neulozi dvakrat */
    Fixly.after(data.addNote(report.id, text), function () {
      noteInput.value = "";
      fitNote();
      renderNotes();
      Fixly.toast("Poznámka uložena", "ti-lock");
    }).then(function () { btn.disabled = false; });
  });

  /* ---------- Komentare - spravce vidi jmeno nahlasovatele ---------- */
  var listEl = document.getElementById("commentsList");

  function renderComments() {
    var comments = data.comments(report.id);

    if (comments.length === 0) {
      listEl.innerHTML = '<p class="comments-empty">Zatím tu nejsou žádné komentáře.</p>';
      return;
    }

    listEl.innerHTML = comments.map(function (c) {
      var author = c.author || (c.byAdmin ? "Školník" : report.author);
      return '<div class="comment-bubble' + (c.byAdmin ? " admin" : "") + '">' +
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
  var fitComment = Fixly.autosize(input);

  document.getElementById("quickReplies").addEventListener("click", function (e) {
    var btn = e.target.closest(".quick-reply");
    if (!btn) return;
    input.value = btn.textContent;
    fitComment();
    input.focus();
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) { input.focus(); return; }

    /* Komentar je videt hned, na server jde na pozadi */
    var result = data.addComment(report.id, text);
    input.value = "";
    fitComment();
    renderComments();
    listEl.scrollTop = listEl.scrollHeight;

    Fixly.after(result, renderComments, function () {
      /* nepovedlo se -> text zpatky do policka, at se da poslat znovu */
      if (!input.value) { input.value = text; fitComment(); }
      renderComments();
    });
  });

  renderCard();
  renderState();
  renderNotes();
  renderComments();
  renderHistory();

  /* Zive aktualizace - novy komentar, poznamka kolegy nebo zmena stavu
     se ukaze bez obnoveni stranky (rozepsany text v polickach zustane) */
  Fixly.onRefresh(function () {
    var fresh = data.byId(report.id);
    if (!fresh) { window.location.href = Fixly.pages.list; return; }
    var stick = listEl.scrollHeight - listEl.scrollTop - listEl.clientHeight < 40;
    report = fresh;
    renderCard();
    renderState();
    renderNotes();
    renderComments();
    renderHistory();
    if (stick) listEl.scrollTop = listEl.scrollHeight;
  });
});
