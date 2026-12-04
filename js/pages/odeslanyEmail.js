/* NAČTENÍ E-MAILU Z PŘEDCHOZÍ STRÁNKY */

const address = sessionStorage.getItem("fixlyResetEmail");

if (address) {
  document.getElementById("address").textContent = address;
}

/* ELEMENTY */

const resend = document.getElementById("resend");
const label = document.getElementById("resendLabel");
const status = document.getElementById("status");

const INFO = Fixly.config.apiUrl
  ? "Odkaz platí 1 hodinu. Nevidíte e-mail? Podívejte se i do složky Spam."
  : "Ukázka rozhraní: e-mail zatím nebyl skutečně odeslán.";

status.textContent = INFO;

/* ODPOČÍTÁVÁNÍ 60 SEKUND (server dřív další e-mail stejně nepošle) */

let timer = null;

function startCountdown() {
  let seconds = 60;

  resend.disabled = true;
  label.textContent = "Poslat znovu (" + seconds + " s)";

  clearInterval(timer);
  timer = setInterval(function () {
    seconds--;

    label.textContent = seconds > 0
      ? "Poslat znovu (" + seconds + " s)"
      : "Poslat znovu";

    if (seconds === 0) {
      clearInterval(timer);
      resend.disabled = !address;   /* bez e-mailu není kam posílat */
    }
  }, 1000);
}

startCountdown();

/* OPĚTOVNÉ ODESLÁNÍ E-MAILU */

resend.addEventListener("click", function () {
  status.classList.remove("error-status");

  if (!Fixly.config.apiUrl) {
    status.textContent = INFO;
    startCountdown();
    return;
  }

  resend.disabled = true;
  status.textContent = "Odesílám…";

  Fixly.api("/auth/zapomenute-heslo", {
    method: "POST",
    body: { email: address, web: Fixly.root }
  })
    .then(function () {
      status.textContent = "Poslali jsme nový odkaz. Platí jen ten nejnovější.";
      startCountdown();
    })
    .catch(function (err) {
      resend.disabled = false;
      status.classList.add("error-status");
      status.textContent = err.status === 0
        ? "Server neodpovídá. Zkuste to prosím za chvíli."
        : err.message;
    });
});
