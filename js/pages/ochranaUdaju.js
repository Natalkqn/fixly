/* Tlačítko Zpět vrátí tam, odkud uživatel přišel (registrace nebo Nastavení).
   Když stránku otevřel napřímo, vede na registraci (nastavené v HTML). */
var backBtn = document.getElementById("backBtn");

backBtn.addEventListener("click", function (e) {
  var from = document.referrer;
  if (from && from.indexOf(location.origin) === 0 && window.history.length > 1) {
    e.preventDefault();
    window.history.back();
  }
});
