/* =========================================================
   Fixly – napojení na backend
   Načítá se v <head> hned po js/data.js.

   Když je nastavená adresa API (Fixly.config.apiUrl v js/core.js),
   přepíše funkce Fixly.data tak, že:
   - čtou data z mezipaměti, kterou naplní jeden požadavek GET /api/bootstrap
     (na detailu hlášení i s fotkou, komentáři a historií),
   - změny posílají na server a vrací Promise (stránky je zpracují přes Fixly.after).
   Bez adresy API (ukázkový režim) tento soubor nic nedělá.
   ========================================================= */
(function () {
  "use strict";

  var Fixly = window.Fixly;
  if (!Fixly || !Fixly.config.apiUrl || !Fixly.data) return;

  var data = Fixly.data;
  var cache = null;

  /* Detail hlášení (?id=5) nebo úprava hlášení (?edit=5) – načteme i jeho fotku a komentáře */
  var params = new URLSearchParams(window.location.search);
  var detailId = Number(params.get("id") || params.get("edit")) || null;

  /* ---------- Pomocné ---------- */
  function readLocal(key, fallback) {
    try { var v = localStorage.getItem(key); return v === null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }

  function writeLocal(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function isAdminRole(role) { return role === "janitor" || role === "admin"; }

  /* ---------- Převod dat ze serveru na tvar, se kterým pracují stránky ---------- */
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
      /* fotky se posílají jen u otevřeného detailu (jsou velké) */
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
      text: n.text,   /* HTML ze serveru – hodnoty v něm jsou už ošetřené */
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

  /* Údaje pro js/pages/loading.js (rozhodne, kam po spuštění aplikace) */
  function saveLocalUser() {
    var stored = readLocal("fixlyUser", {});
    stored.name = cache.user.name;
    stored.email = cache.user.email;
    stored.role = cache.user.role;
    stored.loggedIn = true;
    writeLocal("fixlyUser", stored);
  }

  /* ---------- Mezipaměť dat mezi stránkami ----------
     Každá stránka je samostatný soubor, takže by při každém kliknutí čekala
     na GET /bootstrap. Odpověď si proto pamatujeme v sessionStorage:
     další stránka se vykreslí hned z ní a čerstvá data se stáhnou na pozadí.
     Když se mezitím něco změnilo (např. správce změnil stav), stránka se
     sama obnoví. Společná data a detaily hlášení se ukládají zvlášť. */
  var BOOT_KEY = "fixlyBoot";
  var DETAIL_KEY = "fixlyBootDetail:";
  var MAX_AGE = 10 * 60 * 1000;      /* starší data se nepoužijí, čeká se na server */
  var MAX_DETAILS = 4;               /* kolik detailů (i s fotkami) si pamatovat */
  var raw = null;                    /* poslední odpověď serveru (kvůli uložení) */
  var bootTime = 0;
  var mutated = false;               /* tahle stránka už něco změnila */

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
        /* plno (fotky v detailech) → detaily zahodit, společná data jsou důležitější */
        bootKeys(DETAIL_KEY).forEach(function (k) { sessionStorage.removeItem(k); });
        storeSet(BOOT_KEY, common);
      }
    }
    if (!b.detail) return;

    /* Detailů si pamatujeme jen pár (fotky jsou velké), nejstarší pryč */
    var old = bootKeys(DETAIL_KEY)
      .filter(function (k) { return k !== DETAIL_KEY + b.detail.id; })
      .map(function (k) { return { k: k, t: (storeGet(k) || {}).t || 0 }; })
      .sort(function (a, c) { return c.t - a.t; });
    old.slice(MAX_DETAILS - 1).forEach(function (o) { sessionStorage.removeItem(o.k); });

    var entry = { t: time, token: token, d: b.detail };
    if (!storeSet(DETAIL_KEY + b.detail.id, entry)) {
      old.forEach(function (o) { sessionStorage.removeItem(o.k); });   /* plno → uvolnit a zkusit znovu */
      storeSet(DETAIL_KEY + b.detail.id, entry);
    }
  }

  function fresh(entry, token) {
    return entry && entry.token === token && Date.now() - entry.t < MAX_AGE;
  }

  /* Data z mezipaměti pro tuto stránku, nebo null */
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

  /* Podpis dat – když se liší, server má něco nového */
  function signature(b) {
    return JSON.stringify(withoutDetail(b)) + JSON.stringify(b.detail || null);
  }

  /* Drobná změna jen u nás (přečtené oznámení…) → uložit, ať ji vidí i další stránka */
  function persistLocal() {
    mutated = true;
    if (!raw) return;
    raw.oznameni = cache.notifications;
    saveBoot(raw, bootTime);
  }

  /* Rozepsaný formulář nepřepisujeme obnovením stránky */
  var dirty = false;
  document.addEventListener("input", function () { dirty = true; }, true);

  /* Předběžné načtení detailu hlášení, když uživatel najede / klepne na odkaz */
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

  /* Oznámení, která uživatel otevřel, ale server to ještě nemusel stihnout uložit
     (detail hlášení si stáhne data dřív, než doběhne „přečteno“). Dokud server
     nepotvrdí, že jsou přečtená, ukazujeme je jako přečtená. */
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

  /* Pošle změnu na server; při vypršelém přihlášení pošle uživatele na přihlášení.
     Změna dat = zapamatovaná data už neplatí (další stránka si stáhne čerstvá).
     Výjimka: drobnosti s oznámeními (keepalive) si mezipaměť upraví samy (persistLocal). */
  var pending = 0;                   /* kolik vlastních změn je zrovna na cestě na server */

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

  /* Pošle změnu a znovu načte data, ať stránka hned vidí aktuální stav */
  function sendAndReload(method, path, body) {
    return send(method, path, body).then(function (res) {
      return load().then(function () {
        if (Fixly.refreshNav) Fixly.refreshNav();
        return res;
      });
    });
  }

  /* Čerstvá data dotáhnout na pozadí a stránku pak překreslit
     (stránka nemusí čekat na celé /bootstrap, než ukáže výsledek akce) */
  function reloadInBackground() {
    load().then(function () {
      if (Fixly.refreshNav) Fixly.refreshNav();
      Fixly.refreshHooks.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } });
    }).catch(function () {});
  }

  /* Hlášení ze serveru (po změně) přepíše to v mezipaměti */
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

  /* Drobné akce s oznámeními se projeví hned a na server odejdou na pozadí */
  function quiet(promise) {
    promise.catch(function () {});
  }

  /* =========================================================
     Funkce Fixly.data napojené na server
     (ostatní – byId, stats, findSimilar… – počítají z těchto)
     ========================================================= */
  var serverData = {

    /* ---------- Čtení ---------- */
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

    /* Místnosti i s budovou a patrem (výběr budova → patro → místnost) */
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

    /* Kontakty na správce (vidí je všichni přihlášení) */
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

    /* ---------- Hlášení ---------- */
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
        replaceReport(res.hlaseni);     /* změna je vidět hned, historie se dotáhne na pozadí */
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

    /* Komentář se ukáže HNED (s „Odesílá se…“) a na server jde na pozadí.
       Když se odeslání nepovede, zase zmizí a Promise skončí chybou. */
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
        if (d && Array.isArray(notes)) d.poznamky = notes;   /* server vrací rovnou všechny poznámky */
        return true;
      });
    },

    /* ---------- Místnosti a kategorie ---------- */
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

    /* ---------- Správci, oznámení pro školu, žádosti o roli ---------- */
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

    /* ---------- Uživatel ---------- */
    saveUser: function (patch) {
      var body = {};
      if ("name" in patch) body.jmeno = patch.name;
      if ("email" in patch) body.email = patch.email;
      if ("phone" in patch) body.telefon = patch.phone;
      if ("photo" in patch) body.foto = patch.photo;
      if ("notifyStatus" in patch) body.upozorneni_stav = patch.notifyStatus;
      if ("notifyComments" in patch) body.upozorneni_komentare = patch.notifyComments;

      /* Upozornění v telefonu jsou nastavení tohoto zařízení – zůstávají v prohlížeči */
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

    /* ---------- Oznámení ---------- */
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

    /* Která oznámení už se ukázala jako upozornění v telefonu (pamatuje si zařízení) */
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

  /* ---------- Spuštění stránky ---------- */
  if (!Fixly.token.get()) {
    goLogin();
    return;
  }

  /* ---------- Nová data ze serveru → překreslit stránku ----------
     Stránka, která zaregistrovala Fixly.onRefresh, se překreslí na místě
     (rozepsaný komentář zůstane). Ostatní se tiše obnoví – ale ne, když
     uživatel něco rozepsal, a nejvýš jednou za 10 s (pojistka proti cyklu). */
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

  /* ---------- Živé aktualizace ----------
     Každé 4 s (jen když je stránka vidět) se zeptáme GET /api/verze, jestli se
     na serveru něco změnilo. Když ano, stáhneme čerstvá data a překreslíme.
     Funguje i na Vercelu (ten neumí trvalé WebSocket spojení). */
  var LIVE_MS = 4000;
  var liveVersion = null;
  var liveBusy = false;

  function liveCheck() {
    if (document.hidden || liveBusy || pending > 0 || !cache) return;
    liveBusy = true;
    Fixly.api("/verze").then(function (r) {
      if (liveVersion === null || r.verze === liveVersion) { liveVersion = r.verze; return; }
      return fetchBoot().then(function (b) {
        if (pending > 0) return;                   /* právě posíláme vlastní změnu – zkusíme příště */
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
    /* Hned vykreslit z mezipaměti, čerstvá data stáhnout na pozadí */
    var before = signature(cached);
    apply(cached);
    Fixly.start();

    fetchBoot().then(function (b) {
      if (mutated) return;                         /* mezitím jsme sami něco změnili – necháme to být */
      bootTime = Date.now();
      saveBoot(b, bootTime);
      if (signature(b) !== before) showFresh(b);
    }, function (err) {
      if (err.status === 401) goLogin();           /* jinak nevadí – stránka už data má */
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
