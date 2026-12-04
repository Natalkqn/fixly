/* ELEMENTY */

const pass = document.getElementById("password");
/* „confirmInput", ne „confirm" – jinak by se přepsala funkce window.confirm() */
const confirmInput = document.getElementById("confirmPassword");
const saveBtn = document.getElementById("save");
const status = document.getElementById("status");

/* KÓD Z ODKAZU V E-MAILU (…/noveHeslo.html?kod=…)
   Z adresního řádku se hned smaže (ať nezůstane v historii prohlížeče),
   pro případ obnovení stránky si ho pamatujeme v sessionStorage. */

const params = new URLSearchParams(location.search);
const kod = params.get("kod") || sessionStorage.getItem("fixlyResetKod") || "";

if (params.has("kod")) {
  sessionStorage.setItem("fixlyResetKod", kod);
  history.replaceState(null, "", location.pathname);
}

/* STAVOVÁ ZPRÁVA */

function setStatus(message, isError) {
  status.classList.toggle("error-status", !!isError);
  status.textContent = message;
}

/* NEPLATNÝ ODKAZ – formulář se zamkne */

function lockForm(message) {
  pass.disabled = true;
  confirmInput.disabled = true;
  saveBtn.disabled = true;
  setStatus(message, true);
}

/* S backendem: hned po otevření ověří, jestli odkaz ještě platí */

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

/* HOTOVO – ZPĚT NA PŘIHLÁŠENÍ */

function done(message) {
  document.getElementById("logoDot").classList.add("success");
  setStatus(message);
  setTimeout(function () {
    location.href = "prihlasovaciObrazovka.html";
  }, 2500);
}

/* KONTROLA A ULOŽENÍ NOVÉHO HESLA */

saveBtn.addEventListener("click", function () {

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

  /* Ukázkový režim (bez backendu) – heslo se nikam neukládá */
  if (!Fixly.config.apiUrl) {
    document.getElementById("logoDot").classList.add("success");
    setStatus("Hesla se shodují. Ukázkový režim: heslo se neukládá.");
    return;
  }

  /* S backendem: uloží nové heslo */
  saveBtn.disabled = true;
  setStatus("Ukládám…");

  Fixly.api("/auth/obnova-hesla", { method: "POST", body: { kod: kod, heslo: pass.value } })
    .then(function (res) {
      sessionStorage.removeItem("fixlyResetKod");
      Fixly.token.clear();   /* staré přihlášení na tomto zařízení už neplatí */
      pass.disabled = true;
      confirmInput.disabled = true;
      done(res.message);
    })
    .catch(function (err) {
      saveBtn.disabled = false;
      setStatus(err.status === 0 ? "Server neodpovídá. Zkuste to prosím za chvíli." : err.message, true);
    });
});

/* ENTER V POLÍČKU ULOŽÍ HESLO (stránka nemá <form>) */

for (const input of [pass, confirmInput]) {
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      saveBtn.click();
    }
  });
}
