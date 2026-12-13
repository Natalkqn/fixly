/* =========================================================
   Fixly - napojeni na backend
   Nacita se v <head> hned po js/data.js.

   Kdyz je nastavena adresa API (Fixly.config.apiUrl v js/core.js),
   prepise funkce Fixly.data tak, ze:
   - ctou data z mezipameti, kterou naplni jeden pozadavek GET /api/bootstrap
     (na detailu hlaseni i s fotkou, komentari a historii),
   - zmeny posilaji na server a vraci Promise (stranky je zpracuji pres Fixly.after).
   Bez adresy API (ukazkovy rezim) tento soubor nic nedela.
   ========================================================= */
(function () {
  "use strict";

  var Fixly = window.Fixly;
  if (!Fixly || !Fixly.config.apiUrl || !Fixly.data) return;

  var data = Fixly.data;
  var cache = null;

  /* Detail hlaseni (?id=5) nebo uprava hlaseni (?edit=5) - nacteme i jeho fotku a komentare */
  var params = new URLSearchParams(window.location.search);
  var detailId = Number(params.get("id") || params.get("edit")) || null;

  /* ---------- Pomocne ---------- */
  function readLocal(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }

  function writeLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function isAdminRole(role) { return role === "janitor" || role === "admin"; }

  /* ---------- Prevod dat ze serveru na tvar, se kterym pracuji stranky ---------- */
  function mapUser(u) {
    return {
      id: u.id,
      name: u.jmeno,
      email: u.email || "",
      phone: u.telefon || "",
      photo: u.foto || null,
      position: u.pozice || "",
      role: isAdminRole(u.role) ? "spravce" : "uzivatel",
      loggedIn: true,
      notifyStatus: u.upozorneni_stav !== false,
      notifyComments: u.upozorneni_komentare !== false
    };
  }

  function mapReport(r, detail) {
    var d = detail && detail.id === r.id ? detail : null;
    var photos = d ? (d.fotky && d.fotky.length ? d.fotky : (d.foto ? [d.foto] : [])) : [];
    return {
      id: r.id,
      title: r.titulek,
      description: r.popis || "",
      room: r.mistnost_nazev,
      building: r.mistnost_budova || "",
      floor: r.mistnost_patro || "",
      category: r.kategorie_nazev,
      status: r.stav === "v_reseni" ? "reseni" : r.stav,
      priority: r.priorita || "stredni",
      assignedTo: r.prirazeno || null,
      plannedDate: r.planovano || null,
      date: r.vytvoreno_at,
      resolvedAt: r.vyreseno_at || null,
      confirmed: r.potvrzeno,
      reopened: !!r.znovu_otevreno,
      mergedInto: r.slouceno_do || null,
      supporters: r.podporovatelu || 0,
      meToo: !!r.mam_to_taky,
      mine: !!r.je_moje,
      author: r.autor_jmeno,
      hasPhoto: !!r.ma_foto,
      /* fotky se posilaji jen u otevreneho detailu (jsou velke) */
      photos: photos,
      photo: photos[0] || null
    };
  }

  function mapNotification(n) {
    return {
      id: n.id,
      type: n.typ,
      reportId: n.hlaseni_id,
      link: n.odkaz || null,
      unread: !n.precteno,
      date: n.vytvoreno_at,
      text: n.text,   /* HTML ze serveru - hodnoty v nem jsou uz osetrene */
      time: data.when({ date: n.vytvoreno_at })
    };
  }

  function mapRequest(z) {
    return {
      id: z.id,
      self: !!z.je_moje,
      name: z.jmeno,
      email: z.email,
      position: z.pozice,
      reason: z.duvod,
      date: z.vytvoreno_at,
      status: z.stav
    };
  }

  /* Udaje pro js/pages/loading.js (rozhodne, kam po spusteni aplikace) */
  function saveLocalUser() {
    var stored = readLocal("fixlyUser", {});
    stored.name = cache.user.name;
    stored.email = cache.user.email;
    stored.role = cache.user.role;
    stored.loggedIn = true;
    writeLocal("fixlyUser", stored);
  }

  /* ---------- Mezipamet dat mezi strankami ----------
     Kazda stranka je samostatny soubor, takze by pri kazdem kliknuti cekala
     na GET /bootstrap. Odpoved si proto pamatujeme v sessionStorage:
     dalsi stranka se vykresli hned z ni a cerstva data se stahnou na pozadi.
     Kdyz se mezitim neco zmenilo (napr. spravce zmenil stav), stranka se
     sama obnovi. Spolecna data a detaily hlaseni se ukladaji zvlast. */
  var BOOT_KEY = "fixlyBoot";
  var DETAIL_KEY = "fixlyBootDetail:";
  var MAX_AGE = 10 * 60 * 1000;      /* starsi data se nepouziji, ceka se na server */
  var MAX_DETAILS = 4;               /* kolik detailu (i s fotkami) si pamatovat */
  var raw = null;                    /* posledni odpoved serveru (kvuli ulozeni) */
  var bootTime = 0;
  var mutated = false;               /* tahle stranka uz neco zmenila */

  function storeGet(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch (e) { return null; }
  }

  function storeSet(key, value) {
    try { sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }

  function bootKeys(prefix) {
    var keys = [];
    try {
      for (var i = 0; i < sessionStorage.length; i++) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf(prefix) === 0) keys.push(k);
      }
    } catch (e) {}
    return keys;
  }

  function clearBootCache() {
    bootKeys("fixlyBoot").forEach(function (k) { try { sessionStorage.removeItem(k); } catch (e) {} });
  }

  function withoutDetail(b) {
    var common = Object.assign({}, b);
    delete common.detail;
    return common;
  }

  function saveBoot(b, time, onlyDetail) {
    var token = Fixly.token.get();
    time = time || Date.now();
    if (!onlyDetail) {
      var common = { t: time, token: token, b: withoutDetail(b) };
      if (!storeSet(BOOT_KEY, common)) {
        /* plno (fotky v detailech) -> detaily zahodit, spolecna data jsou dulezitejsi */
        bootKeys(DETAIL_KEY).forEach(function (k) { sessionStorage.removeItem(k); });
        storeSet(BOOT_KEY, common);
      }
    }
    if (!b.detail) return;

    /* Detailu si pamatujeme jen par (fotky jsou velke), nejstarsi pryc */
    var old = bootKeys(DETAIL_KEY)
      .filter(function (k) { return k !== DETAIL_KEY + b.detail.id; })
      .map(function (k) { return { k: k, t: (storeGet(k) || {}).t || 0 }; })
      .sort(function (a, c) { return c.t - a.t; });
    old.slice(MAX_DETAILS - 1).forEach(function (o) { sessionStorage.removeItem(o.k); });

    var entry = { t: time, token: token, d: b.detail };
    if (!storeSet(DETAIL_KEY + b.detail.id, entry)) {
      old.forEach(function (o) { sessionStorage.removeItem(o.k); });   /* plno -> uvolnit a zkusit znovu */
      storeSet(DETAIL_KEY + b.detail.id, entry);
    }
  }

  function fresh(entry, token) {
    return entry && entry.token === token && Date.now() - entry.t < MAX_AGE;
  }

  /* Data z mezipameti pro tuto stranku, nebo null */
  function cachedBoot() {
    var token = Fixly.token.get();
    var c = storeGet(BOOT_KEY);
    if (!fresh(c, token)) return null;
    var b = Object.assign({}, c.b, { detail: null });
    if (detailId && b.hlaseni.some(function (h) { return h.id === detailId; })) {
      var d = storeGet(DETAIL_KEY + detailId);
      if (!fresh(d, token)) return null;
      b.detail = d.d;
    }
    bootTime = c.t;
    return b;
  }

  /* Podpis dat - kdyz se lisi, server ma neco noveho */
  function signature(b) {
    return JSON.stringify(withoutDetail(b)) + JSON.stringify(b.detail || null);
  }

  /* Drobna zmena jen u nas (prectene oznameni...) -> ulozit, at ji vidi i dalsi stranka */
  function persistLocal() {
    mutated = true;
    if (!raw) return;
    raw.oznameni = cache.notifications;
    saveBoot(raw, bootTime);
  }

  /* Rozepsany formular neprepisujeme obnovenim stranky */
  var dirty = false;
  document.addEventListener("input", function () { dirty = true; }, true);

  /* Predbezne nacteni detailu hlaseni, kdyz uzivatel najede / klepne na odkaz */
  var prefetched = {};
  function prefetch(e) {
    var a = e.target && e.target.closest && e.target.closest("a[href]");
    if (!a) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    var id = Number(url.searchParams.get("id") || url.searchParams.get("edit")) || null;
    if (!id || prefetched[id] || id === detailId) return;
    if (fresh(storeGet(DETAIL_KEY + id), Fixly.token.get())) return;
    prefetched[id] = true;
    Fixly.api("/bootstrap?hlaseni=" + id).then(function (b) {
      saveBoot(b, null, mutated);
    }).catch(function () { prefetched[id] = false; });
  }
  document.addEventListener("mouseover", prefetch, { passive: true });
  document.addEventListener("touchstart", prefetch, { passive: true });

  /* ---------- Komunikace se serverem ---------- */
  function goLogin() {
    clearBootCache();
    Fixly.token.clear();
    var stored = readLocal("fixlyUser", {});
    stored.loggedIn = false;
    writeLocal("fixlyUser", stored);
    window.location.replace(Fixly.config.loginUrl);
  }

  function fetchBoot() {
    return Fixly.api("/bootstrap" + (detailId ? "?hlaseni=" + detailId : ""));
  }

  function load() {
    return fetchBoot().then(function (b) {
      bootTime = Date.now();
      saveBoot(b, bootTime);
      apply(b);
    });
  }

  /* Oznameni, ktera uzivatel otevrel, ale server to jeste nemusel stihnout ulozit
     (detail hlaseni si stahne data driv, nez dobehne "precteno"). Dokud server
     nepotvrdi, ze jsou prectena, ukazujeme je jako prectena. */
  var READ_KEY = "fixlyReadIds";

  function rememberRead(ids) {
    var all = (storeGet(READ_KEY) || []).concat(ids);
    storeSet(READ_KEY, all.filter(function (id, i) { return all.indexOf(id) === i; }));
  }

  function applyLocalReads(b) {
    var ids = storeGet(READ_KEY) || [];
    if (!ids.length || !b.oznameni) return;
    var waiting = [];
    b.oznameni.forEach(function (n) {
      if (ids.indexOf(n.id) !== -1 && !n.precteno) {
        n.precteno = true;
        waiting.push(n.id);
      }
    });
    storeSet(READ_KEY, waiting);
  }

  function apply(b) {
    applyLocalReads(b);
    raw = b;
    cache = {
        user: mapUser(b.uzivatel),
        reports: b.hlaseni.map(function (r) { return mapReport(r, b.detail); }),
        rooms: b.mistnosti,
        categories: b.kategorie,
        notifications: b.oznameni,
        announcement: b.skolniOznameni,
        admins: b.spravci,
        contacts: b.kontakty || [],
        requests: b.zadosti,
        detail: b.detail
      };
      saveLocalUser();
  }

  /* Posle zmenu na server; pri vyprselem prihlaseni posle uzivatele na prihlaseni.
     Zmena dat = zapamatovana data uz neplati (dalsi stranka si stahne cerstva).
     Vyjimka: drobnosti s oznamenimi (keepalive) si mezipamet upravi samy (persistLocal). */
  var pending = 0;                   /* kolik vlastnich zmen je zrovna na ceste na server */

  function send(method, path, body, keepalive) {
    mutated = true;
    if (!keepalive) clearBootCache();
    pending++;
    return Fixly.api(path, { method: method, body: body, keepalive: keepalive }).then(function (res) {
      pending--;
      return res;
    }, function (err) {
      pending--;
      if (err.status === 401) goLogin();
      throw err;
    });
  }

  /* Posle zmenu a znovu nacte data, at stranka hned vidi aktualni stav */
  function sendAndReload(method, path, body) {
    return send(method, path, body).then(function (res) {
      return load().then(function () {
        if (Fixly.refreshNav) Fixly.refreshNav();
        return res;
      });
    });
  }

  /* Cerstva data dotahnout na pozadi a stranku pak prekreslit
     (stranka nemusi cekat na cele /bootstrap, nez ukaze vysledek akce) */
  function reloadInBackground() {
    load().then(function () {
      if (Fixly.refreshNav) Fixly.refreshNav();
      Fixly.refreshHooks.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    }).catch(function () {});
  }

  /* Hlaseni ze serveru (po zmene) prepise to v mezipameti */
  function replaceReport(h) {
    if (!h) return;
    var mapped = mapReport(h, cache.detail);
    cache.reports = cache.reports.map(function (r) { return r.id === mapped.id ? mapped : r; });
  }

  function detailOf(id) {
    return cache.detail && cache.detail.id === Number(id) ? cache.detail : null;
  }

  function reportBody(form) {
    return {
      titulek: form.title,
      mistnost: form.room,
      mistnost_id: form.roomId || undefined,
      priorita: form.priority || undefined,
      kategorie: form.category,
      popis: form.description || "",
      fotky: form.photos || (form.photo ? [form.photo] : [])
    };
  }

  function findNotification(id) {
    for (var i = 0; i < cache.notifications.length; i++) {
      if (cache.notifications[i].id === id) return cache.notifications[i];
    }
    return null;
  }

  /* Drobne akce s oznamenimi se projevi hned a na server odejdou na pozadi */
  function quiet(promise) {
    promise.catch(function () {});
  }

  /* =========================================================
     Funkce Fixly.data napojene na server
     (ostatni - byId, stats, findSimilar... - pocitaji z techto)
     ========================================================= */
  var serverData = {

    /* ---------- Cteni ---------- */
    reports: function () {
      return cache.reports.map(function (r) { return Object.assign({}, r); });
    },

    history: function (id) {
      var r = this.byId(id);
      if (!r) return [];
      var d = detailOf(id);
      return [{ text: "Nahlášeno uživatelem " + r.author, date: r.date }].concat(d ? d.historie.map(function (h) {
        return { text: h.text, date: h.vytvoreno_at };
      }) : []);
    },

    comments: function (id) {
      var d = detailOf(id);
      return d ? d.komentare.map(function (c) {
        return {
          author: c.autor_jmeno, byAdmin: !!c.autor_spravce, mine: !!c.je_moje, text: c.obsah, date: c.vytvoreno_at,
          when: c.odesila ? "Odesílá se…" : undefined
        };
      }) : [];
    },

    notes: function (id) {
      var d = detailOf(id);
      return d ? d.poznamky.map(function (n) {
        return { author: n.autor_jmeno, text: n.obsah, date: n.vytvoreno_at };
      }) : [];
    },

    rooms: function () {
      return cache.rooms.map(function (m) { return m.popisek || m.nazev; });
    },

    /* Mistnosti i s budovou a patrem (vyber budova -> patro -> mistnost) */
    roomList: function () {
      return cache.rooms.map(function (m) {
        return { id: m.id, label: m.popisek || m.nazev, name: m.nazev, building: m.budova || "", floor: m.patro || "" };
      });
    },

    categoryList: function () {
      return cache.categories.map(function (k) { return { name: k.nazev, hint: k.napoveda || "" }; });
    },

    admins: function () {
      return cache.admins.map(function (a) {
        return {
          id: String(a.id),
          name: a.jmeno,
          email: a.email,
          position: a.pozice || "Správce"
        };
      });
    },

    /* Kontakty na spravce (vidi je vsichni prihlaseni) */
    contacts: function () {
      return cache.contacts.map(function (k) {
        return { name: k.jmeno, position: k.pozice || "Správce", email: k.email, phone: k.telefon || "" };
      });
    },

    announcement: function () {
      var a = cache.announcement;
      return a ? { id: "s" + a.id, title: a.titulek, text: a.text, date: a.vytvoreno_at } : null;
    },

    roleRequests: function () {
      return cache.requests.map(mapRequest);
    },

    myRoleRequest: function () {
      var mine = this.roleRequests().filter(function (r) { return r.self; });
      return mine.length ? mine[mine.length - 1] : null;
    },

    notifications: function () {
      return cache.notifications.map(mapNotification);
    },

    /* ---------- Hlaseni ---------- */
    addReport: function (form) {
      return send("POST", "/reports", reportBody(form)).then(function (res) {
        return mapReport(res.hlaseni, null);
      });
    },

    editOwnReport: function (id, form) {
      return send("PATCH", "/reports/" + id, reportBody(form)).then(function () { return true; });
    },

    withdrawReport: function (id) {
      return send("DELETE", "/reports/" + id).then(function () { return true; });
    },

    updateReport: function (id, patch) {
      var body = {};
      if ("status" in patch) body.stav = patch.status === "reseni" ? "v_reseni" : patch.status;
      if ("priority" in patch) body.priorita = patch.priority;
      if ("assignedTo" in patch) body.prirazeno = patch.assignedTo || null;
      if ("plannedDate" in patch) body.planovano = patch.plannedDate || null;
      var self = this;
      return send("PATCH", "/reports/" + id + "/sprava", body).then(function (res) {
        replaceReport(res.hlaseni);     /* zmena je videt hned, historie se dotahne na pozadi */
        reloadInBackground();
        return self.byId(id);
      });
    },

    confirmRepair: function (id, ok, text) {
      var self = this;
      return send("POST", "/reports/" + id + "/potvrzeni", { funguje: !!ok, text: text || "" }).then(function (res) {
        replaceReport(res.hlaseni);
        reloadInBackground();
        return self.byId(id);
      });
    },

    addMeToo: function (id) {
      return sendAndReload("POST", "/reports/" + id + "/mam-to-taky").then(function () { return true; });
    },

    removeMeToo: function (id) {
      return sendAndReload("DELETE", "/reports/" + id + "/mam-to-taky").then(function () { return true; });
    },

    merge: function (sourceId, targetId) {
      return send("POST", "/reports/" + sourceId + "/sloucit", { cil_id: targetId }).then(function () { return true; });
    },

    /* Komentar se ukaze HNED (s "Odesila se...") a na server jde na pozadi.
       Kdyz se odeslani nepovede, zase zmizi a Promise skonci chybou. */
    addComment: function (id, text) {
      var d = detailOf(id);
      var temp = null;
      if (d) {
        temp = {
          id: "tmp" + Date.now(), obsah: text, vytvoreno_at: new Date().toISOString(),
          autor_jmeno: cache.user.name, autor_spravce: cache.user.role === "spravce", je_moje: true, odesila: true
        };
        d.komentare.push(temp);
      }
      return send("POST", "/reports/" + id + "/komentare", { obsah: text }).then(function (res) {
        if (temp) {
          delete temp.odesila;
          if (res && res.komentar) { temp.id = res.komentar.id; temp.vytvoreno_at = res.komentar.vytvoreno_at; }
        }
        return true;
      }, function (err) {
        if (d) d.komentare = d.komentare.filter(function (c) { return c !== temp; });
        throw err;
      });
    },

    addNote: function (id, text) {
      return send("POST", "/reports/" + id + "/poznamky", { obsah: text }).then(function (notes) {
        var d = detailOf(id);
        if (d && Array.isArray(notes)) d.poznamky = notes;   /* server vraci rovnou vsechny poznamky */
        return true;
      });
    },

    /* ---------- Mistnosti a kategorie ---------- */
    addRoom: function (name, building, floor) {
      return sendAndReload("POST", "/reports/mistnosti", { nazev: name, budova: building || "", patro: floor || "" })
        .then(function () { return true; });
    },

    removeRoom: function (name) {
      var room = cache.rooms.filter(function (m) { return (m.popisek || m.nazev) === name; })[0];
      if (!room) return Promise.resolve(true);
      return sendAndReload("DELETE", "/reports/mistnosti/" + room.id).then(function () { return true; });
    },

    addCategory: function (name, hint) {
      return sendAndReload("POST", "/reports/kategorie", { nazev: name, napoveda: hint || "" }).then(function () { return true; });
    },

    removeCategory: function (name) {
      var cat = cache.categories.filter(function (k) { return k.nazev === name; })[0];
      if (!cat) return Promise.resolve(true);
      return sendAndReload("DELETE", "/reports/kategorie/" + cat.id).then(function () { return true; });
    },

    saveRooms: function () {
      return Promise.reject(new Error("S backendem použijte addRoom / removeRoom."));
    },

    saveCategories: function () {
      return Promise.reject(new Error("S backendem použijte addCategory / removeCategory."));
    },

    /* ---------- Spravci, oznameni pro skolu, zadosti o roli ---------- */
    removeAdmin: function (id) {
      return sendAndReload("DELETE", "/spravci/" + id).then(function () { return true; });
    },

    saveAnnouncement: function (title, text) {
      return sendAndReload("PUT", "/skola/oznameni", { titulek: title, text: text }).then(function () { return true; });
    },

    removeAnnouncement: function () {
      return sendAndReload("DELETE", "/skola/oznameni").then(function () { return true; });
    },

    requestRole: function (position, reason) {
      return sendAndReload("POST", "/zadosti", { pozice: position, duvod: reason }).then(function () { return true; });
    },

    cancelRoleRequest: function () {
      return sendAndReload("DELETE", "/zadosti/moje").then(function () { return true; });
    },

    decideRoleRequest: function (id, status) {
      return sendAndReload("PATCH", "/zadosti/" + id, { stav: status }).then(function () { return true; });
    },

    /* ---------- Uzivatel ---------- */
    saveUser: function (patch) {
      var body = {};
      if ("name" in patch) body.jmeno = patch.name;
      if ("email" in patch) body.email = patch.email;
      if ("phone" in patch) body.telefon = patch.phone;
      if ("photo" in patch) body.foto = patch.photo;
      if ("notifyStatus" in patch) body.upozorneni_stav = patch.notifyStatus;
      if ("notifyComments" in patch) body.upozorneni_komentare = patch.notifyComments;

      /* Upozorneni v telefonu jsou nastaveni tohoto zarizeni - zustavaji v prohlizeci */
      if ("notifyPush" in patch) {
        var stored = readLocal("fixlyUser", {});
        stored.notifyPush = !!patch.notifyPush;
        writeLocal("fixlyUser", stored);
      }

      if (Object.keys(body).length === 0) return Promise.resolve(true);
      return send("PATCH", "/auth/me", body).then(function (res) {
        cache.user = mapUser(res.user);
        saveLocalUser();
        return true;
      });
    },

    changePassword: function (oldPassword, newPassword) {
      return send("POST", "/auth/heslo", { stare_heslo: oldPassword, nove_heslo: newPassword })
        .then(function () { return true; });
    },

    logout: function () {
      clearBootCache();
      Fixly.token.clear();
      var stored = readLocal("fixlyUser", {});
      stored.loggedIn = false;
      writeLocal("fixlyUser", stored);
      try { sessionStorage.removeItem("fixlyNavIdx"); } catch (e) {}
    },

    reset: function () {},

    /* ---------- Oznameni ---------- */
    markRead: function (id) {
      var n = findNotification(id);
      if (!n || n.precteno) return;
      n.precteno = true;
      rememberRead([n.id]);
      persistLocal();
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("PATCH", "/notifications/" + id + "/precteno", undefined, true));
    },

    markAllRead: function () {
      rememberRead(cache.notifications.filter(function (n) { return !n.precteno; }).map(function (n) { return n.id; }));
      cache.notifications.forEach(function (n) { n.precteno = true; });
      persistLocal();
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("POST", "/notifications/precteno-vse", undefined, true));
    },

    deleteNotification: function (id) {
      cache.notifications = cache.notifications.filter(function (n) { return n.id !== id; });
      persistLocal();
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("DELETE", "/notifications/" + id, undefined, true));
    },

    deleteAllNotifications: function () {
      cache.notifications = [];
      persistLocal();
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("DELETE", "/notifications", undefined, true));
    },

    /* Ktera oznameni uz se ukazala jako upozorneni v telefonu (pamatuje si zarizeni) */
    unpushed: function () {
      var pushed = readLocal("fixlyPushedApi", []);
      return this.notifications().filter(function (n) { return n.unread && pushed.indexOf(n.id) === -1; });
    },

    markPushed: function (ids) {
      writeLocal("fixlyPushedApi", readLocal("fixlyPushedApi", []).concat(ids).slice(-500));
    }
  };

  Object.keys(serverData).forEach(function (key) { data[key] = serverData[key]; });

  Object.defineProperty(data, "user", {
    enumerable: true,
    configurable: true,
    get: function () {
      if (!cache) return { name: "", email: "", phone: "", role: "uzivatel", loggedIn: false, photo: null };
      return Object.assign({}, cache.user, { notifyPush: !!readLocal("fixlyUser", {}).notifyPush });
    }
  });

  /* ---------- Spusteni stranky ---------- */
  if (!Fixly.token.get()) {
    goLogin();
    return;
  }

  /* ---------- Nova data ze serveru -> prekreslit stranku ----------
     Stranka, ktera zaregistrovala Fixly.onRefresh, se prekresli na miste
     (rozepsany komentar zustane). Ostatni se tise obnovi - ale ne, kdyz
     uzivatel neco rozepsal, a nejvys jednou za 10 s (pojistka proti cyklu). */
  function showFresh(b) {
    var unreadBefore = data.unreadCount();
    apply(b);
    if (Fixly.refreshNav) Fixly.refreshNav();
    Fixly.renderAvatars();
    if (data.unreadCount() > unreadBefore) Fixly.toast("Máte nové oznámení", "ti-bell");

    if (Fixly.refreshHooks.length) {
      Fixly.refreshHooks.forEach(function (fn) {
        try { fn(); } catch (e) { console.error(e); }
      });
      return;
    }
    var last = Number(sessionStorage.getItem("fixlyBootReload")) || 0;
    if (dirty || Date.now() - last < 10000) return;
    try { sessionStorage.setItem("fixlyBootReload", String(Date.now())); } catch (e) {}
    location.reload();
  }

  /* ---------- Zive aktualizace ----------
     Kazde 4 s (jen kdyz je stranka videt) se zeptame GET /api/verze, jestli se
     na serveru neco zmenilo. Kdyz ano, stahneme cerstva data a prekreslime.
     Funguje i na Vercelu (ten neumi trvale WebSocket spojeni). */
  var LIVE_MS = 4000;
  var liveVersion = null;
  var liveBusy = false;

  function liveCheck() {
    if (document.hidden || liveBusy || pending > 0 || !cache) return;
    liveBusy = true;
    Fixly.api("/verze").then(function (r) {
      if (liveVersion === null || r.verze === liveVersion) { liveVersion = r.verze; return; }
      return fetchBoot().then(function (b) {
        if (pending > 0) return;                   /* prave posilame vlastni zmenu - zkusime priste */
        liveVersion = r.verze;
        bootTime = Date.now();
        saveBoot(b, bootTime);
        if (signature(b) !== signature(raw)) showFresh(b);
      });
    }).catch(function (err) {
      if (err && err.status === 401) goLogin();
    }).then(function () { liveBusy = false; });
  }

  function startLive() {
    liveCheck();
    setInterval(liveCheck, LIVE_MS);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) liveCheck(); });
  }

  var cached = cachedBoot();

  if (cached) {
    /* Hned vykreslit z mezipameti, cerstva data stahnout na pozadi */
    var before = signature(cached);
    apply(cached);
    Fixly.start();

    fetchBoot().then(function (b) {
      if (mutated) return;                         /* mezitim jsme sami neco zmenili - nechame to byt */
      bootTime = Date.now();
      saveBoot(b, bootTime);
      if (signature(b) !== before) showFresh(b);
    }, function (err) {
      if (err.status === 401) goLogin();           /* jinak nevadi - stranka uz data ma */
    }).then(startLive);
  } else {
    Fixly.loader.show();
    load().then(function () {
      Fixly.start();
      startLive();
    }, function (err) {
      if (err.status === 401) goLogin();
      else Fixly.serverDown(err.status ? err.message : null);
    });
  }
})();
