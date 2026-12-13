const loginBtn = document.getElementById("loginBtn");
const logoDot = document.querySelector(".logo .b");

const emailInput = document.getElementById("email");
const emailBox = document.getElementById("emailBox");
const emailMessage = document.getElementById("emailMessage");

const passwordInput = document.getElementById("password");
const passwordBox = document.getElementById("passwordBox");
const togglePassword = document.getElementById("togglePassword");

/* Kontrola formatu e-mailu */
const emailRegex = /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

function checkEmail() {
  const email = emailInput.value.trim();

  emailBox.classList.remove("valid", "invalid");

  if (email === "") {
    return false;
  }

  const isValid =
    email.length <= 254 &&
    emailRegex.test(email);

  const icon = emailMessage.querySelector("i");
  const text = emailMessage.querySelector("span");

  if (isValid) {
    emailBox.classList.remove("valid", "invalid");
  } else {
    emailBox.classList.add("invalid");
    icon.className = "ti ti-alert-circle";
    text.textContent =
      "Zadejte platný e-mail, například jmeno@email.cz";
  }

  return isValid;
}

/* Behem psani e-mailu nezobrazovat upozorneni */
emailInput.addEventListener("input", function () {
  emailBox.classList.remove("valid", "invalid");
});

/* Kontrola az po opusteni policka */
emailInput.addEventListener("blur", function () {
  emailInput.value = emailInput.value.trim().toLowerCase();
  checkEmail();
});

/* Ocicko u hesla */
togglePassword.addEventListener("click", function () {
  const isHidden = passwordInput.type === "password";

  passwordInput.type = isHidden ? "text" : "password";

  togglePassword.innerHTML = isHidden
    ? '<i class="ti ti-eye-off" aria-hidden="true"></i>'
    : '<i class="ti ti-eye" aria-hidden="true"></i>';

  togglePassword.setAttribute(
    "aria-label",
    isHidden ? "Skrýt heslo" : "Zobrazit heslo"
  );

  togglePassword.setAttribute("aria-pressed", String(isHidden));
});

/* Pri psani hesla skryt predchozi chybu */
passwordInput.addEventListener("input", function () {
  passwordBox.classList.remove("invalid");
});

/* Prihlaseni */
loginBtn.addEventListener("click", function () {
  const emailValid = checkEmail();
  const passwordValid = passwordInput.value.length >= 8;

  /* Prazdny e-mail */
  if (emailInput.value.trim() === "") {
    emailBox.classList.add("invalid");

    emailMessage.querySelector("i").className =
      "ti ti-alert-circle";

    emailMessage.querySelector("span").textContent =
      "Vyplňte prosím e-mailovou adresu.";
  }

  /* Kontrola hesla */
  passwordBox.classList.toggle("invalid", !passwordValid);

  if (!passwordValid) {
    document.querySelector("#passwordMessage span").textContent =
      passwordInput.value.length === 0
        ? "Zadejte prosím heslo."
        : "Heslo musí mít alespoň 8 znaků.";
  }

  /* Nepokracovat, pokud neco chybi nebo je e-mail chybny */
  if (!emailValid || !passwordValid) {
    return;
  }

  const email = emailInput.value.trim().toLowerCase();

  /* S backendem: overi e-mail a heslo server a vrati token a roli */
  if (Fixly.config.apiUrl) {
    loginBtn.disabled = true;
    Fixly.api("/auth/login", { method: "POST", body: { email: email, heslo: passwordInput.value } })
      .then(function (res) {
        finish(Fixly.saveSession(res.token, res.user));
      })
      .catch(function (err) {
        loginBtn.disabled = false;
        if (err.status === 0 && Fixly.offerDemo()) return;
        passwordBox.classList.add("invalid");
        document.querySelector("#passwordMessage span").textContent = err.status === 0
          ? "Server neodpovídá. Zkuste to prosím za chvíli."
          : err.message;
      });
    return;
  }

  /* Ukazkovy rezim (bez backendu) - roli spravce dostane ten, kdo
     - se prihlasi e-mailem, ktery obsahuje "skolnik" nebo "spravce" (napr. skolnik@oavm.cz), nebo
     - ma v Nastaveni schvalenou zadost o roli spravce. */
  let role = /skolnik|spravce/.test(email) ? "spravce" : "uzivatel";

  try {
    const requests = JSON.parse(localStorage.getItem("fixlyRoleRequests") || "[]");
    if (requests.some(function (r) { return r.self && r.status === "approved"; })) role = "spravce";

    const user = JSON.parse(localStorage.getItem("fixlyUser") || "{}");
    user.role = role;
    user.email = email;
    user.loggedIn = true;
    localStorage.setItem("fixlyUser", JSON.stringify(user));
  } catch (e) {}

  finish(role);
});

/* Uspesne prihlaseni - rozsviti fajfku a presmeruje podle role */
function finish(role) {
  logoDot.classList.add("success");
  loginBtn.disabled = true;   /* at se neprihlasuje dvakrat */

  setTimeout(function () {
    window.location.href = role === "spravce" ? "spravceHlavni.html" : "uzivatelHlavni.html";
  }, 1500);
}

/* Enter v policku prihlasi (stranka nema <form>, takze to neudela sam prohlizec) */
[emailInput, passwordInput].forEach(function (input) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") loginBtn.click();
  });
});

/* Navrat tlacitkem Zpet - vratit tlacitko a logo do puvodniho stavu */
window.addEventListener("pageshow", function (e) {
  if (!e.persisted) return;
  loginBtn.disabled = false;
  logoDot.classList.remove("success");
});
