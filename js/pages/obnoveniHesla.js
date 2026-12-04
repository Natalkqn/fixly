/* ELEMENTY */

const email = document.getElementById("email");
const box = document.getElementById("emailBox");
const sendBtn = document.getElementById("sendBtn");
const status = document.getElementById("status");

const emailRegex =
  /^[A-Za-z0-9_+\-]+(?:\.[A-Za-z0-9_+\-]+)*@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/;

/* ZOBRAZENÍ CHYBY */

function showError(message) {
  box.classList.add("invalid");

  box.querySelector(".error span").textContent = message;
}

/* KONTROLA E-MAILU */

function validateEmail(showEmpty) {
  email.value = email.value.trim().toLowerCase();

  box.classList.remove("invalid");

  if (!email.value) {
    if (showEmpty) {
      showError("Vyplňte prosím e-mailovou adresu.");
    }

    return false;
  }

  if (!emailRegex.test(email.value)) {
    showError(
      "Zadejte platný e-mail, například jmeno@email.cz"
    );

    return false;
  }

  return true;
}

/* BĚHEM PSANÍ SKRÝT CHYBU */

email.addEventListener("input", function () {
  box.classList.remove("invalid");
});

/* KONTROLA PO OPUŠTĚNÍ POLÍČKA */

email.addEventListener("blur", function () {
  validateEmail(false);
});

/* HOTOVO – PŘECHOD NA STRÁNKU „ZKONTROLUJTE E-MAIL" */

function sent() {
  /* E-mail pro další obrazovku (ukáže ho a umí poslat odkaz znovu) */
  sessionStorage.setItem("fixlyResetEmail", email.value);

  /* Zelená fajfka v logu */
  document.getElementById("logoDot").classList.add("success");

  status.classList.remove("error-status");
  status.textContent = "Odkaz pro obnovení hesla je na cestě.";

  setTimeout(function () {
    location.href = "odeslanyEmail.html";
  }, 900);
}

/* ODESLÁNÍ ŽÁDOSTI */

sendBtn.addEventListener("click", function () {

  if (!validateEmail(true)) {
    return;
  }

  /* Ukázkový režim (bez backendu) – e-mail se neposílá */
  if (!Fixly.config.apiUrl) {
    sent();
    return;
  }

  /* S backendem: server pošle e-mail s odkazem.
     „web" = adresa tohoto webu, aby odkaz v e-mailu vedl sem. */
  sendBtn.disabled = true;
  status.classList.remove("error-status");
  status.textContent = "Odesílám…";

  Fixly.api("/auth/zapomenute-heslo", {
    method: "POST",
    body: { email: email.value, web: Fixly.root }
  })
    .then(sent)
    .catch(function (err) {
      sendBtn.disabled = false;
      status.classList.add("error-status");
      status.textContent = err.status === 0
        ? "Server neodpovídá. Zkuste to prosím za chvíli."
        : err.message;
    });
});

/* ENTER V POLÍČKU ODEŠLE ŽÁDOST (stránka nemá <form>) */

email.addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    sendBtn.click();
  }
});
