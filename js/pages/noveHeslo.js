/* ELEMENTY */

const pass = document.getElementById("password");
/* „confirmInput", ne „confirm" – jinak by se přepsala funkce window.confirm() */
const confirmInput = document.getElementById("confirmPassword");

/* ZOBRAZENÍ CHYBY */

function showError(input, message) {
  const box = input.closest(".field");

  box.classList.add("invalid");

  box.querySelector(".error span").textContent = message;
}

/* SKRYTÍ CHYBY BĚHEM PSANÍ */

for (const input of [pass, confirmInput]) {
  input.addEventListener("input", function () {
    input.closest(".field").classList.remove("invalid");
  });
}

/* OČIČKA PRO ZOBRAZENÍ HESLA */

document
  .querySelectorAll(".toggle-password")
  .forEach(function (button) {

    button.addEventListener("click", function () {
      const input = document.getElementById(
        button.dataset.target
      );

      const visible = input.type === "password";

      input.type = visible ? "text" : "password";

      button.innerHTML = visible
        ? '<i class="ti ti-eye-off"></i>'
        : '<i class="ti ti-eye"></i>';

      button.setAttribute(
        "aria-pressed",
        String(visible)
      );

      button.setAttribute(
        "aria-label",
        visible ? "Skrýt heslo" : "Zobrazit heslo"
      );
    });

  });

/* KONTROLA A ULOŽENÍ NOVÉHO HESLA */

document
  .getElementById("save")
  .addEventListener("click", function () {

    let valid = true;

    /* SMAZÁNÍ PŘEDCHOZÍCH CHYB */

    for (const input of [pass, confirmInput]) {
      input.closest(".field").classList.remove("invalid");
    }

    /* KONTROLA NOVÉHO HESLA */

    if (!pass.value) {
      showError(pass, "Zadejte nové heslo.");
      valid = false;

    } else if (pass.value.length < 8) {
      showError(
        pass,
        "Heslo musí mít alespoň 8 znaků."
      );

      valid = false;

    } else if (!/[0-9]/.test(pass.value)) {
      showError(
        pass,
        "Heslo musí obsahovat alespoň jedno číslo."
      );

      valid = false;
    }

    /* KONTROLA POTVRZENÍ HESLA */

    if (!confirmInput.value) {
      showError(
        confirmInput,
        "Potvrďte prosím heslo."
      );

      valid = false;

    } else if (pass.value !== confirmInput.value) {
      showError(
        confirmInput,
        "Hesla se neshodují."
      );

      valid = false;
    }

    /* PŘI CHYBĚ NEPOKRAČOVAT */

    if (!valid) {
      return;
    }

    /* ZELENÁ FAJFKA V LOGU */

    document
      .getElementById("logoDot")
      .classList.add("success");

    /* INFORMAČNÍ ZPRÁVA */

    document.getElementById("status").textContent =
      "Hesla se shodují. Uložení nového hesla vyžaduje backend a platný odkaz.";

  });

/* ENTER V POLÍČKU ULOŽÍ HESLO (stránka nemá <form>) */

for (const input of [pass, confirmInput]) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      document.getElementById("save").click();
    }
  });
}
