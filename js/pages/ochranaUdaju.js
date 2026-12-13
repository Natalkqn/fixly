/* Tlacitko Zpet vrati tam, odkud uzivatel prisel (registrace nebo Nastaveni).
   Kdyz stranku otevrel naprimo, vede na registraci (nastavene v HTML). */
var backBtn = document.getElementById("backBtn");

backBtn.addEventListener("click", function (e) {
  var from = document.referrer;
  if (from && from.indexOf(location.origin) === 0 && window.history.length > 1) {
    e.preventDefault();
    window.history.back();
  }
});
