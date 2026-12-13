/* =========================================================
   Fixly – stránka Oznámení (sdílí ji uživatel i správce)
   Oznámení se berou podle role z Fixly.data.notifications().
   ========================================================= */
Fixly.ready(function () {
  "use strict";

  var data = Fixly.data;

  /* Ikona a barva podle typu oznámení */
  var TYPES = {
    progress: ["ti-tools", "orange"],
    comment:  ["ti-message-circle", ""],
    resolved: ["ti-check", "green"],
    rejected: ["ti-x", "red"],
    planned:  ["ti-calendar-event", "green"],
    merged:   ["ti-git-merge", "grey"],
    "new":    ["ti-file-alert", ""],
    role:     ["ti-user-plus", "orange"],
    metoo:    ["ti-users", ""],
    reopen:   ["ti-refresh", "red"],
    confirm:  ["ti-thumb-up", "green"],
    withdraw: ["ti-trash", "grey"]
  };

  var listEl = document.getElementById("notifList");
  var readAllBtn = document.getElementById("readAllBtn");
  var deleteAllBtn = document.getElementById("deleteAllBtn");

  function render() {
    var items = data.notifications();

    if (items.length === 0) {
      listEl.innerHTML = '<div class="notif-empty"><i class="ti ti-bell-off" aria-hidden="true"></i>Žádná oznámení. Až se něco stane, dáme vám vědět.</div>';
    } else {
      listEl.innerHTML = items.map(function (n) {
        var t = TYPES[n.type] || ["ti-bell", ""];
        /* Kam oznámení vede: vlastní odkaz, detail hlášení, nebo nikam */
        var href = n.link || (n.reportId ? Fixly.pages.detail + "?id=" + n.reportId + "&from=oznameni" : "");
        var tag = href ? 'a href="' + href + '"' : "div";
        var close = href ? "a" : "div";

        return '<div class="notif-item' + (n.unread ? " unread" : "") + '" data-id="' + n.id + '">' +
          '<' + tag + ' class="notif-link">' +
            '<div class="notif-icon ' + t[1] + '"><i class="ti ' + t[0] + '" aria-hidden="true"></i></div>' +
            '<div class="notif-content">' +
              '<p class="notif-text">' + n.text + '</p>' +
              '<span class="notif-time">' + Fixly.esc(n.time) + '</span>' +
            '</div>' +
          '</' + close + '>' +
          '<button type="button" class="notif-delete" aria-label="Smazat oznámení"><i class="ti ti-x" aria-hidden="true"></i></button>' +
        '</div>';
      }).join("");
    }

    var anyUnread = data.unreadCount() > 0;
    readAllBtn.disabled = !anyUnread;
    readAllBtn.querySelector("span").textContent = anyUnread ? "Přečíst vše" : "Vše přečteno";
    deleteAllBtn.disabled = items.length === 0;
  }

  listEl.addEventListener("click", function (e) {
    var item = e.target.closest(".notif-item");
    if (!item) return;
    var id = Number(item.getAttribute("data-id"));

    /* Smazání jednoho oznámení (s krátkou animací) */
    if (e.target.closest(".notif-delete")) {
      item.classList.add("removing");
      setTimeout(function () {
        data.deleteNotification(id);
        render();
      }, 220);
      return;
    }

    /* Kliknutí na oznámení ho označí jako přečtené – zešedne hned,
       ještě než se otevře detail (po návratu Zpět už je šedé) */
    data.markRead(id);
    if (e.target.closest("a")) item.classList.remove("unread");
    else render();
  });

  /* Návrat tlačítkem Zpět: prohlížeč ukáže stránku z paměti,
     proto ji překreslíme podle aktuálních dat */
  window.addEventListener("pageshow", function (e) {
    if (e.persisted) render();
  });

  readAllBtn.addEventListener("click", function () {
    data.markAllRead();
    render();
  });

  deleteAllBtn.addEventListener("click", function () {
    if (!confirm("Opravdu smazat všechna oznámení?")) return;
    data.deleteAllNotifications();
    render();
    Fixly.toast("Oznámení smazána", "ti-trash");
  });

  render();
  Fixly.onRefresh(render);   /* nové oznámení se objeví samo */
});
