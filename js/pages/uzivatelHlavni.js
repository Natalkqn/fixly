/* Jmeno a pozdrav podle denni doby */
Fixly.ready(function () {
  document.getElementById("userName").textContent = Fixly.data.user.name;

  var hour = new Date().getHours();
  document.getElementById("greetingText").textContent =
    hour < 11 ? "Dobré ráno," :
    hour < 18 ? "Dobrý den," :
    "Dobrý večer,";
});

/* Oznameni od spravce + jeho zavreni (pamatuje si, ktere oznameni uz uzivatel zavrel,
   takze nove oznameni se zase ukaze) */
Fixly.ready(function () {
  var banner = document.getElementById("noticeBanner");
  var closeBtn = document.getElementById("noticeCloseBtn");
  var notice = Fixly.data.announcement();

  var closedId = null;
  try { closedId = localStorage.getItem("fixlyNoticeClosed"); } catch (e) {}

  if (!notice || closedId === notice.id) {
    banner.style.display = "none";
    return;
  }

  document.getElementById("noticeTitle").textContent = notice.title;
  document.getElementById("noticeText").textContent = notice.text;

  closeBtn.addEventListener("click", function () {
    banner.classList.add("closing");
    setTimeout(function () {
      banner.style.display = "none";
      try { localStorage.setItem("fixlyNoticeClosed", notice.id); } catch (e) {}
    }, 250);
  });
});

/* Nedavno opraveno - posledni 3 vyresena hlaseni ve skole */
Fixly.ready(function () {
  var data = Fixly.data;
  var esc = Fixly.esc;

  function renderNews() {
  var done = data.reports()
    .filter(function (r) { return r.status === "vyreseno" && r.resolvedAt; })
    .sort(function (a, b) { return new Date(b.resolvedAt) - new Date(a.resolvedAt); })
    .slice(0, 3);

  document.getElementById("newsList").innerHTML = done.length
    ? done.map(function (r) {
        return '<a class="news-item" href="' + Fixly.pages.detail + '?id=' + r.id + '&from=home">' +
          '<i class="ti ti-circle-check" aria-hidden="true"></i>' +
          '<div class="news-item-main">' +
            '<div class="news-item-title">' + esc(r.title) + '</div>' +
            '<div class="news-item-meta">' + esc(r.room) + ' · opraveno ' + esc(data.when({ date: r.resolvedAt }).toLowerCase()) + '</div>' +
          '</div>' +
        '</a>';
      }).join("")
    : '<p class="news-empty">Zatím tu nic není.</p>';
  }

  renderNews();

  /* Zive aktualizace - opravene zavady a cisla se zmeni samy */
  Fixly.onRefresh(function () {
    renderNews();
    var stats = data.stats();
    document.getElementById("statTotal").textContent = String(stats.total);
    document.getElementById("statActive").textContent = String(stats.active);
  });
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

/* Cisla se pri nacteni rozpocitaji od 0 stejnym tempem - vyssi cislo trva dele */
Fixly.ready(function () {
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Skutecna cisla z dat */
  var stats = Fixly.data.stats();
  document.getElementById("statTotal").dataset.count = String(stats.total);
  document.getElementById("statActive").dataset.count = String(stats.active);

  var counters = Array.prototype.slice.call(document.querySelectorAll(".stat-number[data-count]"))
    .map(function (el) {
      return { el: el, target: Math.max(0, Math.round(Number(el.dataset.count) || 0)), last: -1 };
    });

  if (reduceMotion) {
    counters.forEach(function (c) { c.el.textContent = String(c.target); });
    return;
  }

  counters.forEach(function (c) { c.el.textContent = "0"; });

  var maxTarget = Math.max.apply(null, counters.map(function (c) { return c.target; }).concat(1));
  var duration = 1300;
  var startDelay = 200;

  setTimeout(function () {
    var startTime = performance.now();

    function step(now) {
      var progress = Math.min((now - startTime) / duration, 1);
      var animated = progress * maxTarget;   /* linearni = stale stejne tempo */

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

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        counters.forEach(function (c) { c.el.textContent = String(c.target); });
      }
    }
    requestAnimationFrame(step);
  }, startDelay);
});
