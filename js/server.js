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
    return {
      id: r.id,
      title: r.titulek,
      description: r.popis || "",
      room: r.mistnost_nazev,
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
      /* fotka se posílá jen u otevřeného detailu (je velká) */
      photo: detail && detail.id === r.id ? detail.foto : null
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

  /* ---------- Komunikace se serverem ---------- */
  function goLogin() {
    Fixly.token.clear();
    var stored = readLocal("fixlyUser", {});
    stored.loggedIn = false;
    writeLocal("fixlyUser", stored);
    window.location.replace(Fixly.config.loginUrl);
  }

  function load() {
    return Fixly.api("/bootstrap" + (detailId ? "?hlaseni=" + detailId : "")).then(function (b) {
      cache = {
        user: mapUser(b.uzivatel),
        reports: b.hlaseni.map(function (r) { return mapReport(r, b.detail); }),
        rooms: b.mistnosti,
        categories: b.kategorie,
        notifications: b.oznameni,
        announcement: b.skolniOznameni,
        admins: b.spravci,
        requests: b.zadosti,
        detail: b.detail
      };
      saveLocalUser();
    });
  }

  /* Pošle změnu na server; při vypršelém přihlášení pošle uživatele na přihlášení */
  function send(method, path, body, keepalive) {
    return Fixly.api(path, { method: method, body: body, keepalive: keepalive }).catch(function (err) {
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

  function detailOf(id) {
    return cache.detail && cache.detail.id === Number(id) ? cache.detail : null;
  }

  function reportBody(form) {
    return {
      titulek: form.title,
      mistnost: form.room,
      kategorie: form.category,
      popis: form.description || "",
      foto: form.photo || null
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
        return { author: c.autor_jmeno, byAdmin: !!c.autor_spravce, mine: !!c.je_moje, text: c.obsah, date: c.vytvoreno_at };
      }) : [];
    },

    notes: function (id) {
      var d = detailOf(id);
      return d ? d.poznamky.map(function (n) {
        return { author: n.autor_jmeno, text: n.obsah, date: n.vytvoreno_at };
      }) : [];
    },

    rooms: function () {
      return cache.rooms.map(function (m) { return m.nazev; });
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
      return sendAndReload("PATCH", "/reports/" + id + "/sprava", body).then(function () { return self.byId(id); });
    },

    confirmRepair: function (id, ok, text) {
      var self = this;
      return sendAndReload("POST", "/reports/" + id + "/potvrzeni", { funguje: !!ok, text: text || "" })
        .then(function () { return self.byId(id); });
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

    addComment: function (id, text) {
      return sendAndReload("POST", "/reports/" + id + "/komentare", { obsah: text }).then(function () { return true; });
    },

    addNote: function (id, text) {
      return sendAndReload("POST", "/reports/" + id + "/poznamky", { obsah: text }).then(function () { return true; });
    },

    /* ---------- Místnosti a kategorie ---------- */
    addRoom: function (name) {
      return sendAndReload("POST", "/reports/mistnosti", { nazev: name }).then(function () { return true; });
    },

    removeRoom: function (name) {
      var room = cache.rooms.filter(function (m) { return m.nazev === name; })[0];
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
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("PATCH", "/notifications/" + id + "/precteno", undefined, true));
    },

    markAllRead: function () {
      cache.notifications.forEach(function (n) { n.precteno = true; });
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("POST", "/notifications/precteno-vse", undefined, true));
    },

    deleteNotification: function (id) {
      cache.notifications = cache.notifications.filter(function (n) { return n.id !== id; });
      if (Fixly.refreshNav) Fixly.refreshNav();
      quiet(send("DELETE", "/notifications/" + id, undefined, true));
    },

    deleteAllNotifications: function () {
      cache.notifications = [];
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

  load().then(function () {
    Fixly.start();
  }, function (err) {
    if (err.status === 401) goLogin();
    else Fixly.serverDown(err.status ? err.message : null);
  });
})();
