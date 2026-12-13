const pass = document.getElementById("password");
/* "confirmInput", ne "confirm" - jinak by se prepsala funkce window.confirm() */
const confirmInput = document.getElementById("confirmPassword");
const saveBtn = document.getElementById("save");
const status = document.getElementById("status");

/* KOD Z ODKAZU V E-MAILU (.../noveHeslo.html?kod=...)
   Z adresniho radku se hned smaze (at nezustane v historii prohlizece),
   pro pripad obnoveni stranky si ho pamatujeme v sessionStorage. */

const params = new URLSearchParams(location.search);
const kod = params.get("kod") || sessionStorage.getItem("fixlyResetKod") || "";

if (params.has("kod")) {
  sessionStorage.setItem("fixlyResetKod", kod);
  history.replaceState(null, "", location.pathname);
}

/* STAVOVA ZPRAVA */

function setStatus(message, isError) {
  status.classList.toggle("error-status", !!isError);
  status.textContent = message;
}

/* NEPLATNY ODKAZ - formular se zamkne */

function lockForm(message) {
  pass.disabled = true;
  confirmInput.disabled = true;
  saveBtn.disabled = true;
  setStatus(message, true);
}

/* S backendem: hned po otevreni overi, jestli odkaz jeste plati */

if (Fixly.config.apiUrl) {
  if (!kod) {
    lockForm("Tahle stránka funguje jen z odkazu v e-mailu. Požádejte o obnovení hesla na přihlašovací obrazovce.");
  } else {
    Fixly.api("/auth/obnova-hesla/overit", { method: "POST", body: { kod: kod } })
      .then(function (res) {
        setStatus("Nové heslo pro účet " + res.email + ".");
      })
      .catch(function (err) {
        if (err.status === 0) {
          setStatus("Server neodpovídá. Zkuste stránku za chvíli obnovit.", true);
        } else {
          sessionStorage.removeItem("fixlyResetKod");
          lockForm(err.message);
        }
      });
  }
}

/* ZOBRAZENI CHYBY */

function showError(input, message) {
  const box = input.closest(".field");

  box.classList.add("invalid");

  box.querySelector(".error span").textContent = message;
}

/* SKRYTI CHYBY BEHEM PSANI */

for (const input of [pass, confirmInput]) {
  input.addEventListener("input", function () {
    input.closest(".field").classList.remove("invalid");
  });
}

/* OCICKA PRO ZOBRAZENI HESLA */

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

/* HOTOVO - ZPET NA PRIHLASENI */

function done(message) {
  document.getElementById("logoDot").classList.add("success");
  setStatus(message);
  setTimeout(function () {
    location.href = "prihlasovaciObrazovka.html";
  }, 2500);
}

/* KONTROLA A ULOZENI NOVEHO HESLA */

saveBtn.addEventListener("click", function () {

  let valid = true;

  /* SMAZANI PREDCHOZICH CHYB */

  for (const input of [pass, confirmInput]) {
    input.closest(".field").classList.remove("invalid");
  }

  /* KONTROLA NOVEHO HESLA */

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

  /* KONTROLA POTVRZENI HESLA */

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

  /* PRI CHYBE NEPOKRACOVAT */

  if (!valid) {
    return;
  }

  /* Ukazkovy rezim (bez backendu) - heslo se nikam neuklada */
  if (!Fixly.config.apiUrl) {
    document.getElementById("logoDot").classList.add("success");
    setStatus("Hesla se shodují. Ukázkový režim: heslo se neukládá.");
    return;
  }

  /* S backendem: ulozi nove heslo */
  saveBtn.disabled = true;
  setStatus("Ukládám…");

  Fixly.api("/auth/obnova-hesla", { method: "POST", body: { kod: kod, heslo: pass.value } })
    .then(function (res) {
      sessionStorage.removeItem("fixlyResetKod");
      Fixly.token.clear();   /* stare prihlaseni na tomto zarizeni uz neplati */
      pass.disabled = true;
      confirmInput.disabled = true;
      done(res.message);
    })
    .catch(function (err) {
      saveBtn.disabled = false;
      setStatus(err.status === 0 ? "Server neodpovídá. Zkuste to prosím za chvíli." : err.message, true);
    });
});

/* ENTER V POLICKU ULOZI HESLO (stranka nema <form>) */

for (const input of [pass, confirmInput]) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      saveBtn.click();
    }
  });
}
