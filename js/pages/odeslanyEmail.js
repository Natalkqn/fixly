/* NAČTENÍ E-MAILU Z PŘEDCHOZÍ STRÁNKY */

const address = sessionStorage.getItem("fixlyResetEmail");

if (address) {
  document.getElementById("address").textContent = address;
}

/* ELEMENTY */

const resend = document.getElementById("resend");
const label = document.getElementById("resendLabel");
const status = document.getElementById("status");

/* ODPOČÍTÁVÁNÍ 60 SEKUND */

let seconds = 60;

const timer = setInterval(function () {
  seconds--;

  label.textContent = seconds > 0
    ? "Poslat znovu (" + seconds + " s)"
    : "Poslat znovu";

  if (seconds === 0) {
    clearInterval(timer);
    resend.disabled = false;
  }
}, 1000);

/* OPĚTOVNÉ ODESLÁNÍ E-MAILU */

resend.addEventListener("click", function () {
  status.textContent =
    "Pro skutečné opětovné odeslání je potřeba backend.";
});
