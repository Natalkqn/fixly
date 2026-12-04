/* Očička u hesel – fungují nezávisle */
const passwordButtons = document.querySelectorAll(".toggle-password");

passwordButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    const input = document.getElementById(button.dataset.target);
    const isHidden = input.type === "password";

    input.type = isHidden ? "text" : "password";

    button.innerHTML = isHidden
      ? '<i class="ti ti-eye-off" aria-hidden="true"></i>'
      : '<i class="ti ti-eye" aria-hidden="true"></i>';

    button.setAttribute(
      "aria-label",
      isHidden ? "Skrýt heslo" : "Zobrazit heslo"
    );

    button.setAttribute("aria-pressed", String(isHidden));
  });
});

const fullname = document.getElementById("fullname");
const email = document.getElementById("email");
const password = document.getElementById("password");
const confirmPassword = document.getElementById("confirmPassword");
const registerBtn = document.getElementById("registerBtn");
const logoDot = document.querySelector(".logo .b");

const emailRegex = /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

/* Registrovat se jde jen školním e-mailem (doména je v js/core.js) */
const EMAIL_EXAMPLE = "Zadejte platný e-mail, například novak12345@" + Fixly.config.emailDomain;
const SCHOOL_EMAIL_MSG = "Použijte prosím školní e-mail končící na @" + Fixly.config.emailDomain;

/* Zobrazí červené upozornění */
function showError(input, message) {
  const box = input.closest(".okynko");
  const text = box.querySelector(".field-message span");

  text.textContent = message;
  box.classList.add("invalid");
}

/* Skryje upozornění */
function clearError(input) {
  input.closest(".okynko").classList.remove("invalid");
}

/* Při psaní se upozornění schová */
[fullname, email, password, confirmPassword].forEach(function (input) {
  input.addEventListener("input", function () {
    clearError(input);
  });
});

/* E-mail kontrolujeme až po opuštění políčka */
email.addEventListener("blur", function () {
  email.value = email.value.trim().toLowerCase();

  if (email.value !== "" && !emailRegex.test(email.value)) {
    showError(email, EMAIL_EXAMPLE);
  } else if (email.value !== "" && !Fixly.isSchoolEmail(email.value)) {
    showError(email, SCHOOL_EMAIL_MSG);
  } else {
    clearError(email);
  }
});

/* Kontrola registrace po kliknutí na tlačítko */
registerBtn.addEventListener("click", function () {
  let valid = true;

  /* Stejná pravidla jako v Nastavení: jméno aspoň 3 znaky */
  if (fullname.value.trim().length < 3) {
    showError(fullname, "Zadejte prosím jméno a příjmení.");
    valid = false;
  }

  if (email.value.trim() === "") {
    showError(email, "Vyplňte prosím e-mailovou adresu.");
    valid = false;
  } else if (!emailRegex.test(email.value.trim())) {
    showError(email, EMAIL_EXAMPLE);
    valid = false;
  } else if (!Fixly.isSchoolEmail(email.value.trim())) {
    showError(email, SCHOOL_EMAIL_MSG);
    valid = false;
  }

  if (password.value === "") {
    showError(password, "Zadejte prosím heslo.");
    valid = false;
  } else if (password.value.length < 8) {
    showError(password, "Heslo musí mít alespoň 8 znaků.");
    valid = false;
  } else if (!/[0-9]/.test(password.value)) {
    showError(password, "Heslo musí obsahovat alespoň jedno číslo.");
    valid = false;
  }

  if (confirmPassword.value.trim() === "") {
    showError(confirmPassword, "Potvrďte prosím heslo.");
    valid = false;
  } else if (password.value !== confirmPassword.value) {
    showError(confirmPassword, "Hesla se neshodují.");
    valid = false;
  }

  /* Pokud některý údaj není v pořádku, ukončíme funkci */
  if (!valid) {
    return;
  }

  /* S backendem: účet vytvoří server a rovnou přihlásí */
  if (Fixly.config.apiUrl) {
    registerBtn.disabled = true;
    Fixly.api("/auth/register", {
      method: "POST",
      body: { jmeno: fullname.value.trim(), email: email.value.trim().toLowerCase(), heslo: password.value, web: Fixly.root }
    }).then(function (res) {
      Fixly.saveSession(res.token, res.user);
      finish();
    }).catch(function (err) {
      registerBtn.disabled = false;
      if (err.status === 0 && Fixly.offerDemo()) return;
      if (err.status === 0) showError(password, "Server neodpovídá. Zkuste to prosím za chvíli.");
      else if (/e-mail/i.test(err.message)) showError(email, err.message);
      else if (/jméno/i.test(err.message)) showError(fullname, err.message);
      else showError(password, err.message);
    });
    return;
  }

  /* Ukázkový režim: každý nový účet je běžný uživatel. O roli správce lze požádat v Nastavení. */
  try {
    const user = JSON.parse(localStorage.getItem("fixlyUser") || "{}");
    user.role = "uzivatel";
    user.name = fullname.value.trim();
    user.email = email.value.trim().toLowerCase();
    user.phone = "";     /* nový účet nepřebírá telefon ani fotku po předchozím */
    user.photo = null;
    user.loggedIn = true;
    localStorage.setItem("fixlyUser", JSON.stringify(user));
  } catch (e) {}

  finish();
});

/* Úspěšná registrace – rozsvítí fajfku a přesměruje na hlavní stránku */
function finish() {
  logoDot.classList.add("success");
  registerBtn.disabled = true;   /* ať se neregistruje dvakrát */

  setTimeout(function () {
    window.location.href = "uzivatelHlavni.html";
  }, 1500);
}

/* Enter v políčku odešle registraci (stránka nemá <form>) */
[fullname, email, password, confirmPassword].forEach(function (input) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") registerBtn.click();
  });
});

/* Návrat tlačítkem Zpět – vrátit tlačítko a logo do původního stavu */
window.addEventListener("pageshow", function (e) {
  if (!e.persisted) return;
  registerBtn.disabled = false;
  logoDot.classList.remove("success");
});
