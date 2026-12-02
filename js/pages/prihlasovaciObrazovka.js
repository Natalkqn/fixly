const loginBtn = document.getElementById("loginBtn");
const logoDot = document.querySelector(".logo .b");

const emailInput = document.getElementById("email");
const emailBox = document.getElementById("emailBox");
const emailMessage = document.getElementById("emailMessage");

const passwordInput = document.getElementById("password");
const passwordBox = document.getElementById("passwordBox");
const togglePassword = document.getElementById("togglePassword");

/* Kontrola formátu e-mailu */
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

/* Během psaní e-mailu nezobrazovat upozornění */
emailInput.addEventListener("input", function () {
  emailBox.classList.remove("valid", "invalid");
});

/* Kontrola až po opuštění políčka */
emailInput.addEventListener("blur", function () {
  emailInput.value = emailInput.value.trim().toLowerCase();
  checkEmail();
});

/* Očičko u hesla */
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

/* Při psaní hesla skrýt předchozí chybu */
passwordInput.addEventListener("input", function () {
  passwordBox.classList.remove("invalid");
});

/* Přihlášení */
loginBtn.addEventListener("click", function () {
  const emailValid = checkEmail();
  const passwordValid = passwordInput.value.length >= 8;

  /* Prázdný e-mail */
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

  /* Nepokračovat, pokud něco chybí nebo je e-mail chybný */
  if (!emailValid || !passwordValid) {
    return;
  }

  /* Úspěšné přihlášení (zatím bez backendu) – rozsvítí fajfku a přesměruje.

     DEMO, dokud není backend: roli správce dostane ten, kdo
     - se přihlásí e-mailem, který obsahuje „skolnik" nebo „spravce" (např. skolnik@skola.cz), nebo
     - má v Nastavení schválenou žádost o roli správce.
     Až bude backend, roli vrátí server v odpovědi na přihlášení. */
  const email = emailInput.value.trim().toLowerCase();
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

  logoDot.classList.add("success");
  loginBtn.disabled = true;   /* ať se nepřihlašuje dvakrát */

  setTimeout(function () {
    window.location.href = role === "spravce" ? "spravceHlavni.html" : "uzivatelHlavni.html";
  }, 1500);
});

/* Enter v políčku přihlásí (stránka nemá <form>, takže to neudělá sám prohlížeč) */
[emailInput, passwordInput].forEach(function (input) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") loginBtn.click();
  });
});

/* Návrat tlačítkem Zpět – vrátit tlačítko a logo do původního stavu */
window.addEventListener("pageshow", function (e) {
  if (!e.persisted) return;
  loginBtn.disabled = false;
  logoDot.classList.remove("success");
});
