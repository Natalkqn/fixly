/* ELEMENTY */

const email = document.getElementById("email");
const box = document.getElementById("emailBox");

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

/* ODESLÁNÍ ŽÁDOSTI */

document
  .getElementById("sendBtn")
  .addEventListener("click", function () {

    if (!validateEmail(true)) {
      return;
    }

    /* ULOŽENÍ E-MAILU PRO DALŠÍ OBRAZOVKU */

    sessionStorage.setItem(
      "fixlyResetEmail",
      email.value
    );

    /* ZELENÁ FAJFKA V LOGU */

    document
      .getElementById("logoDot")
      .classList.add("success");

    /* INFORMAČNÍ ZPRÁVA */

    document.getElementById("status").textContent =
      "Poslali jsme Vám e-mail pro obnovení hesla.";

    /* PŘECHOD NA DALŠÍ STRÁNKU */

    setTimeout(function () {
      location.href = "odeslanyEmail.html";
    }, 900);

  });

/* ENTER V POLÍČKU ODEŠLE ŽÁDOST (stránka nemá <form>) */

email.addEventListener("keydown", function (e) {
  if (e.key === "Enter") {
    document.getElementById("sendBtn").click();
  }
});
