Fixly.ready(function () {
  var user = Fixly.data.user;

  document.getElementById("profileName").textContent = user.name;
  document.getElementById("nameInput").value = user.name;
  document.getElementById("emailInput").value = user.email || "";
  document.getElementById("phoneInput").value = user.phone || "";

  /* Odhlášení – rovnou na přihlašovací obrazovku */
  var logoutBtn = document.getElementById("logoutBtn");
  logoutBtn.setAttribute("href", Fixly.config.loginUrl);
  logoutBtn.addEventListener("click", function () { Fixly.data.logout(); });

  /* Chybové hlášky u políček */
  function setError(input, message) {
    var g = input.closest(".form-group");
    g.classList.add("invalid");
    g.querySelector(".form-error span").textContent = message;
  }

  function clearErrors(form) {
    form.querySelectorAll(".form-group").forEach(function (g) { g.classList.remove("invalid"); });
  }

  document.querySelectorAll(".input-control").forEach(function (input) {
    input.addEventListener("input", function () {
      var g = input.closest(".form-group");
      if (g) g.classList.remove("invalid");
    });
  });

  var emailRegex = /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

  /* Uložení profilu */
  var profileForm = document.getElementById("profileForm");
  profileForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors(profileForm);

    var nameInput = document.getElementById("nameInput");
    var emailInput = document.getElementById("emailInput");
    var phoneInput = document.getElementById("phoneInput");
    var name = nameInput.value.trim();
    var email = emailInput.value.trim().toLowerCase();
    var phone = phoneInput.value.trim();
    var valid = true;

    if (name.length < 3) { setError(nameInput, "Zadejte prosím jméno a příjmení."); valid = false; }
    if (email && !emailRegex.test(email)) { setError(emailInput, "Zadejte platný e-mail, například novak12345@" + Fixly.config.emailDomain + "."); valid = false; }
    /* Nový e-mail musí být školní (stávající účty s jiným e-mailem si ho můžou nechat) */
    else if (email && email !== (user.email || "").toLowerCase() && !Fixly.isSchoolEmail(email)) {
      setError(emailInput, "Použijte prosím školní e-mail končící na @" + Fixly.config.emailDomain + "."); valid = false;
    }
    if (phone && !/^\+?[0-9 ]{9,16}$/.test(phone)) { setError(phoneInput, "Zadejte telefon ve tvaru +420 123 456 789."); valid = false; }
    if (!valid) return;

    Fixly.after(Fixly.data.saveUser({ name: name, email: email, phone: phone }), function (ok) {
      if (!ok) {
        Fixly.toast("Změny se nepodařilo uložit", "ti-alert-triangle");
        return;
      }
      emailInput.value = email;
      document.getElementById("profileName").textContent = name;
      Fixly.renderAvatars();   /* iniciály podle nového jména */
      Fixly.toast("Změny profilu byly uloženy");
    });
  });

  /* Změna hesla – s backendem ověří současné heslo a uloží nové
     (v ukázkovém režimu se jen zkontroluje formulář) */
  var passwordForm = document.getElementById("passwordForm");
  passwordForm.addEventListener("submit", function (e) {
    e.preventDefault();
    clearErrors(passwordForm);

    var oldInput = document.getElementById("oldPass");
    var newInput = document.getElementById("newPass");
    var newInput2 = document.getElementById("newPass2");
    var valid = true;

    if (!oldInput.value) { setError(oldInput, "Zadejte prosím současné heslo."); valid = false; }

    if (!newInput.value) { setError(newInput, "Zadejte prosím nové heslo."); valid = false; }
    else if (newInput.value.length < 8) { setError(newInput, "Nové heslo musí mít alespoň 8 znaků."); valid = false; }
    else if (!/[0-9]/.test(newInput.value)) { setError(newInput, "Nové heslo musí obsahovat alespoň jedno číslo."); valid = false; }
    else if (newInput.value === oldInput.value) { setError(newInput, "Nové heslo musí být jiné než současné."); valid = false; }

    if (!newInput2.value) { setError(newInput2, "Zadejte prosím nové heslo ještě jednou."); valid = false; }
    else if (newInput.value !== newInput2.value) { setError(newInput2, "Hesla se neshodují."); valid = false; }

    if (!valid) return;

    Fixly.after(Fixly.data.changePassword(oldInput.value, newInput.value), function () {
      oldInput.value = "";
      newInput.value = "";
      newInput2.value = "";
      Fixly.toast("Heslo bylo změněno");
    }, function (err) {
      if (err && /současné/i.test(err.message)) setError(oldInput, err.message);
    });
  });

  /* Nahrání profilovky – zmenší se, ať se vejde do úložiště */
  document.getElementById("avatarInput").addEventListener("change", function (e) {
    var file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    Fixly.compressImage(file, 256, function (url) {
      if (!url) { Fixly.toast("Vyberte prosím obrázek (JPG nebo PNG)", "ti-alert-triangle"); return; }
      Fixly.after(Fixly.data.saveUser({ photo: url }), function (ok) {
        if (!ok) { Fixly.toast("Fotku se nepodařilo uložit", "ti-alert-triangle"); return; }
        Fixly.renderAvatars();
        Fixly.toast("Profilová fotka změněna");
      });
    });
  });

  /* Tmavý režim přepínač */
  var darkSw = document.getElementById("darkSwitch");
  function syncDark() {
    darkSw.setAttribute("aria-checked", String(Fixly.theme.get() === "dark"));
  }
  syncDark();
  darkSw.addEventListener("click", function () {
    Fixly.theme.toggle();
    syncDark();
  });

  /* Notifikace přepínače */
  var statusSw = document.getElementById("notifStatusSwitch");
  var commentSw = document.getElementById("notifCommentSwitch");

  statusSw.setAttribute("aria-checked", String(user.notifyStatus));
  commentSw.setAttribute("aria-checked", String(user.notifyComments));

  /* Přepínač se přepne hned; když se uložení nepovede, vrátí se zpět */
  function toggleSetting(sw, key) {
    var val = sw.getAttribute("aria-checked") !== "true";
    sw.setAttribute("aria-checked", String(val));
    var patch = {};
    patch[key] = val;
    Fixly.after(Fixly.data.saveUser(patch), null, function () {
      sw.setAttribute("aria-checked", String(!val));
    });
  }

  statusSw.addEventListener("click", function () { toggleSetting(statusSw, "notifyStatus"); });
  commentSw.addEventListener("click", function () { toggleSetting(commentSw, "notifyComments"); });

  /* Upozornění v telefonu (vyžaduje povolení prohlížeče) */
  var pushSw = document.getElementById("notifPushSwitch");
  var pushSub = document.getElementById("notifPushSub");
  var pushOn = user.notifyPush && Fixly.push.supported() && Notification.permission === "granted";
  pushSw.setAttribute("aria-checked", String(pushOn));

  if (!Fixly.push.supported()) {
    pushSub.textContent = "Funguje po spuštění na webu (https) nebo z plochy telefonu";
  }

  pushSw.addEventListener("click", function () {
    if (pushSw.getAttribute("aria-checked") === "true") {
      pushSw.setAttribute("aria-checked", "false");
      Fixly.data.saveUser({ notifyPush: false });
      return;
    }
    Fixly.push.enable(function (ok, reason) {
      if (!ok) {
        Fixly.toast(reason === "denied" ? "Upozornění jsou v prohlížeči zakázaná" : "Tento prohlížeč upozornění nepodporuje", "ti-alert-triangle");
        return;
      }
      pushSw.setAttribute("aria-checked", "true");
      Fixly.data.saveUser({ notifyPush: true });
      Fixly.toast("Upozornění v telefonu zapnuta");
    });
  });

  /* ================= Role ================= */
  var esc = Fixly.esc;
  var data = Fixly.data;
  var isAdmin = data.isAdmin();
  var roleCard = document.getElementById("roleCard");

  document.getElementById("profileRole").textContent = data.roleLabel[user.role];

  /* Správce má jiné texty u upozornění */
  if (isAdmin) {
    document.getElementById("notifStatusLabel").textContent = "Nová hlášení";
    document.getElementById("notifStatusSub").textContent = "Upozornění, když někdo nahlásí závadu";
    document.getElementById("notifCommentLabel").textContent = "Komentáře uživatelů";
    document.getElementById("notifCommentSub").textContent = "Upozornění na odpovědi nahlašovatelů";
  }

  var pills = {
    pending:  '<span class="role-pill pending"><i class="ti ti-clock" aria-hidden="true"></i> Čeká</span>',
    approved: '<span class="role-pill approved"><i class="ti ti-check" aria-hidden="true"></i> Schváleno</span>',
    rejected: '<span class="role-pill rejected"><i class="ti ti-x" aria-hidden="true"></i> Zamítnuto</span>'
  };

  /* ---------- Běžný uživatel: žádost o roli správce ---------- */
  function renderUserRole() {
    var req = data.myRoleRequest();
    var status = req ? req.status : null;

    var html =
      '<div class="role-card-head">' +
        '<div class="setting-info">' +
          '<i class="ti ti-shield-check" aria-hidden="true"></i>' +
          '<div>' +
            '<div class="setting-title">Role správce</div>' +
            '<div class="setting-sub">Pro školníky, správce IT a vedení</div>' +
          '</div>' +
        '</div>' +
        (status ? pills[status] : "") +
      '</div>';

    if (status === "pending") {
      html += '<p class="role-text">Žádost odeslána ' + esc(data.when(req).toLowerCase()) +
              '. Čeká na schválení správcem.</p>' +
              '<button type="button" class="btn-outline danger" data-action="cancel">Zrušit žádost</button>';
    } else if (status === "approved") {
      html += '<p class="role-text">Žádost byla schválena. Po novém přihlášení uvidíte pohled správce.</p>' +
              '<a href="' + Fixly.config.loginUrl + '" class="btn-main btn-link">' +
                '<i class="ti ti-login" aria-hidden="true"></i> Přihlásit se znovu</a>';
    } else if (status === "rejected") {
      html += '<p class="role-text">Vaše žádost byla zamítnuta. Pokud jde o omyl, můžete požádat znovu.</p>' +
              '<button type="button" class="btn-main" data-action="request">Požádat znovu</button>';
    } else {
      html += '<p class="role-text">Opravujete závady ve škole? Požádejte o přístup ke správě všech hlášení.</p>' +
              '<button type="button" class="btn-main" data-action="request">' +
                '<i class="ti ti-user-shield" aria-hidden="true"></i> Požádat o roli správce</button>';
    }

    roleCard.innerHTML = html;
  }

  /* ---------- Správce: schvalování žádostí ---------- */
  function renderRequests() {
    var order = { pending: 0, approved: 1, rejected: 1 };
    var list = data.roleRequests().slice().sort(function (a, b) {
      return (order[a.status] - order[b.status]) || (new Date(b.date) - new Date(a.date));
    });

    if (list.length === 0) {
      roleCard.innerHTML = '<p class="request-empty">Zatím nepřišly žádné žádosti.</p>';
      return;
    }

    roleCard.innerHTML = '<div class="request-list">' + list.map(function (r) {
      var meta = [r.email, data.when(r)].filter(Boolean).map(esc).join(" · ");
      return '<div class="request-item">' +
        '<div class="request-top">' +
          '<div>' +
            '<div class="request-name">' + esc(r.name) + '</div>' +
            '<div class="request-meta">' + meta + '</div>' +
          '</div>' +
          (r.status !== "pending" ? pills[r.status] : "") +
        '</div>' +
        '<div class="request-reason">' + esc(r.reason) + '</div>' +
        (r.status === "pending"
          ? '<div class="request-actions">' +
              '<button type="button" class="btn-outline danger" data-action="reject" data-id="' + r.id + '">Zamítnout</button>' +
              '<button type="button" class="btn-main approve" data-action="approve" data-id="' + r.id + '">Schválit</button>' +
            '</div>'
          : "") +
      '</div>';
    }).join("") + '</div>';
  }

  function renderRole() {
    if (isAdmin) renderRequests(); else renderUserRole();
  }

  if (isAdmin) {
    document.getElementById("roleSectionLabel").textContent = "Žádosti o roli správce";
    document.getElementById("adminOnly").hidden = false;
    document.getElementById("adminsGroup").hidden = false;
    document.getElementById("contactsGroup").hidden = true;   /* správce má seznam správců */
  }

  renderRole();

  /* ---------- Správci (jen pro správce) ---------- */
  var adminsCard = document.getElementById("adminsCard");

  function renderAdmins() {
    var rows = '<div class="admin-row">' +
      '<div class="admin-avatar">' + esc(Fixly.initials(data.user.name)) + '</div>' +
      '<div class="admin-info"><div class="admin-name">' + esc(data.user.name) + '</div>' +
      '<div class="admin-meta">Přihlášený správce</div></div>' +
      '<span class="you-tag">Vy</span></div>';

    rows += data.admins().filter(function (a) { return a.name !== data.user.name; }).map(function (a) {
      return '<div class="admin-row">' +
        '<div class="admin-avatar">' + esc(Fixly.initials(a.name)) + '</div>' +
        '<div class="admin-info"><div class="admin-name">' + esc(a.name) + '</div>' +
        '<div class="admin-meta">' + esc([a.position, a.email].filter(Boolean).join(" · ")) + '</div></div>' +
        '<button type="button" class="btn-remove" data-remove="' + esc(a.id) + '" data-name="' + esc(a.name) + '">Odebrat</button>' +
      '</div>';
    }).join("");

    adminsCard.innerHTML = rows +
      '<p class="admins-note"><i class="ti ti-info-circle" aria-hidden="true"></i>' +
      'Jméno, pozici, e-mail a telefon správců vidí uživatelé v Nastavení v části Kontakty a pomoc.</p>';
  }

  if (isAdmin) {
    renderAdmins();
    adminsCard.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-remove]");
      if (!btn) return;
      if (!confirm("Opravdu odebrat roli správce uživateli " + btn.getAttribute("data-name") + "?")) return;
      Fixly.after(data.removeAdmin(btn.getAttribute("data-remove")), function () {
        renderAdmins();
        Fixly.toast("Role správce odebrána", "ti-user-minus");
      });
    });
  }

  /* ---------- Kontakty a pomoc (pro běžné uživatele) ---------- */
  var contactsCard = document.getElementById("contactsCard");

  function renderContacts() {
    var people = data.contacts();
    var intro = '<p class="contacts-intro">Potřebujete poradit nebo spěchá oprava? Ozvěte se správcům.</p>';

    if (!people.length) {
      contactsCard.innerHTML = intro + '<p class="contacts-empty">Zatím tu není žádný správce.</p>';
      return;
    }

    contactsCard.innerHTML = intro + people.map(function (p) {
      var links = "";
      if (p.email) {
        links += '<a class="contact-link" href="mailto:' + esc(p.email) + '" title="Napsat e-mail">' +
          '<i class="ti ti-mail" aria-hidden="true"></i><span>' + esc(p.email) + '</span></a>';
      }
      if (p.phone) {
        links += '<a class="contact-link" href="tel:' + esc(p.phone.replace(/[^\d+]/g, "")) + '" title="Zavolat">' +
          '<i class="ti ti-phone" aria-hidden="true"></i><span>' + esc(p.phone) + '</span></a>';
      }
      return '<div class="contact-row">' +
        '<div class="admin-avatar">' + esc(Fixly.initials(p.name)) + '</div>' +
        '<div class="contact-body">' +
          '<div class="admin-name">' + esc(p.name) + '</div>' +
          '<div class="contact-position">' + esc(p.position) + '</div>' +
          (links ? '<div class="contact-links">' + links + '</div>' : "") +
        '</div>' +
      '</div>';
    }).join("");
  }

  if (!isAdmin) {
    renderContacts();
    Fixly.onRefresh(renderContacts);
  }
  document.getElementById("phoneHint").hidden = !isAdmin;

  /* Odkaz z oznámení: uzivatelNastaveni.html#zadosti */
  if (window.location.hash === "#zadosti") {
    setTimeout(function () { roleCard.scrollIntoView({ behavior: "smooth", block: "center" }); }, 150);
  }

  /* Kliknutí na tlačítka v kartě role */
  var roleSheet = Fixly.sheet("roleSheet");

  roleCard.addEventListener("click", function (e) {
    var btn = e.target.closest("[data-action]");
    if (!btn) return;
    var action = btn.getAttribute("data-action");

    if (action === "request") {
      roleSheet.open();
    } else if (action === "cancel") {
      btn.disabled = true;
      Fixly.after(data.cancelRoleRequest(), function () {
        renderRole();
        Fixly.toast("Žádost byla zrušena", "ti-info-circle");
      }, function () { btn.disabled = false; });
    } else if (action === "approve" || action === "reject") {
      btn.disabled = true;
      var decision = action === "approve" ? "approved" : "rejected";
      Fixly.after(data.decideRoleRequest(Number(btn.getAttribute("data-id")), decision), function () {
        renderRole();
        if (isAdmin) renderAdmins();   /* schválený člověk přibude mezi správce */
        Fixly.toast(action === "approve" ? "Žádost schválena" : "Žádost zamítnuta",
                    action === "approve" ? "ti-circle-check" : "ti-circle-x");
      }, function () { btn.disabled = false; });
    }
  });

  /* Odeslání žádosti */
  var reasonField = document.getElementById("roleReasonField");
  var reasonInput = document.getElementById("roleReason");

  reasonInput.addEventListener("input", function () { reasonField.classList.remove("invalid"); });

  document.getElementById("roleForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var reason = reasonInput.value.trim();
    if (reason.length < 10) {
      reasonField.classList.add("invalid");
      reasonInput.focus();
      return;
    }

    /* Všichni správci mají stejnou pozici „Správce" */
    Fixly.after(data.requestRole("Správce", reason), function () {
      reasonInput.value = "";
      roleSheet.close();
      renderRole();
      Fixly.toast("Žádost odeslána ke schválení");
    });
  });
});
