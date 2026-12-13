Fixly.ready(function () {
  var esc = Fixly.esc;
  var data = Fixly.data;
  var s = data.statistics();

  function plural(n, one, few, many) {
    return n === 1 ? one : (n >= 2 && n <= 4 ? few : many);
  }

  document.getElementById("subtitle").textContent = "Celkem " + s.total + " hlášení ve škole";

  /* ---------- Hlavni cisla ---------- */
  /* Dokud neni nic vyresene, prumer ani mira potvrzeni nedavaji smysl -> pomlcka */
  var avg = s.avgHours;
  document.getElementById("kpiAvg").innerHTML = !s.resolvedTotal ? "–"
    : avg < 48
      ? Math.round(avg) + "<small>hod.</small>"
      : (avg / 24).toFixed(1).replace(".", ",") + "<small>dne</small>";

  document.getElementById("kpiOpen").textContent = s.open;
  document.getElementById("kpiResolved").textContent = s.resolved30;
  document.getElementById("kpiOverdue").textContent = s.overdue;
  document.getElementById("kpiConfirmed").innerHTML = !s.resolvedTotal ? "–"
    : Math.round(s.confirmedRate * 100) + "<small>%</small>";
  if (s.overdue > 0) document.getElementById("kpiOverdueCard").classList.add("alert");

  /* ---------- Bublina s podrobnostmi ---------- */
  var tip = document.getElementById("chartTip");

  function showTip(el, html) {
    var r = el.getBoundingClientRect();
    tip.innerHTML = html;
    tip.style.left = Math.min(Math.max(r.left + r.width / 2, 130), window.innerWidth - 130) + "px";
    tip.style.top = r.top + "px";
    tip.classList.add("show");
  }

  function hideTip() { tip.classList.remove("show"); }

  function bindTips(container) {
    container.addEventListener("pointerover", function (e) {
      var el = e.target.closest("[data-tip]");
      if (el) showTip(el, el.getAttribute("data-tip"));
    });
    container.addEventListener("pointerout", function (e) {
      if (e.target.closest("[data-tip]")) hideTip();
    });
    container.addEventListener("focusin", function (e) {
      var el = e.target.closest("[data-tip]");
      if (el) showTip(el, el.getAttribute("data-tip"));
    });
    container.addEventListener("focusout", hideTip);
    container.addEventListener("click", function (e) {
      var el = e.target.closest("[data-tip]");
      if (el) showTip(el, el.getAttribute("data-tip"));
    });
  }

  window.addEventListener("scroll", hideTip, { passive: true });

  /* ---------- Stav hlaseni - rozdeleny pruh ---------- */
  var STATES = [
    ["nove", "Nové"], ["reseni", "V řešení"], ["vyreseno", "Vyřešené"], ["zamitnuto", "Zamítnuté"]
  ];
  var counted = STATES.reduce(function (sum, st) { return sum + s.byStatus[st[0]]; }, 0) || 1;
  var stack = document.getElementById("statusStack");

  stack.innerHTML = STATES.filter(function (st) { return s.byStatus[st[0]] > 0; }).map(function (st) {
    var n = s.byStatus[st[0]];
    var pct = Math.round(n / counted * 100);
    return '<button type="button" class="stack-seg s-' + st[0] + '" data-n="' + n + '" ' +
      'aria-label="' + st[1] + ': ' + n + '" ' +
      'data-tip="<strong>' + st[1] + '</strong>' + n + ' ' + plural(n, "hlášení", "hlášení", "hlášení") + ' · ' + pct + ' %"></button>';
  }).join("");
  /* Sirka dilku podle poctu hlaseni */
  stack.querySelectorAll(".stack-seg").forEach(function (seg) { seg.style.flex = seg.getAttribute("data-n"); });
  stack.setAttribute("aria-label", STATES.map(function (st) { return st[1] + " " + s.byStatus[st[0]]; }).join(", "));

  document.getElementById("statusLegend").innerHTML = STATES.map(function (st) {
    return '<li><span class="swatch s-' + st[0] + '"></span>' + st[1] + '<span class="val">' + s.byStatus[st[0]] + '</span></li>';
  }).join("");

  document.getElementById("statusSub").textContent =
    Math.round(s.byStatus.vyreseno / counted * 100) + " % hlášení je už vyřešeno";

  bindTips(stack);

  /* ---------- Vodorovne pruhy ---------- */
  function renderBars(id, rows, link) {
    var max = Math.max.apply(null, rows.map(function (r) { return r.count; }).concat(1));
    var el = document.getElementById(id);

    el.innerHTML = rows.map(function (r) {
      var w = Math.max(3, Math.round(r.count / max * 100));
      var tipText = "<strong>" + esc(r.name) + "</strong>" + r.count + " celkem · " + r.open + " " +
        plural(r.open, "otevřené", "otevřená", "otevřených");
      return '<li class="bar-row" tabindex="0" data-tip="' + esc(tipText) + '" ' +
        'aria-label="' + esc(r.name) + ': ' + r.count + ' hlášení, z toho ' + r.open + ' otevřených">' +
        '<span class="bar-name">' + esc(r.name) + '</span>' +
        '<span class="bar-val">' + r.count + (r.open ? ' <span>(' + r.open + ')</span>' : "") + '</span>' +
        '<div class="bar-track" aria-hidden="true"><div class="bar-fill" data-w="' + w + '"></div></div>' +
      '</li>';
    }).join("");

    bindTips(el);

    /* Pruhy "dojedou" na svou delku */
    requestAnimationFrame(function () {
      el.querySelectorAll(".bar-fill").forEach(function (f) { f.style.width = f.getAttribute("data-w") + "%"; });
    });
  }

  renderBars("catBars", s.byCategory);
  renderBars("roomBars", s.byRoom);
});
