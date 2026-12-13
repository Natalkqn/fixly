const buttons = document.querySelectorAll(".btn");
const dot = document.querySelector(".b");

buttons.forEach(button => {
  button.addEventListener("click", function(event) {
    event.preventDefault();

    const destination = this.href;

    // Zabrani opakovanemu kliknuti
    buttons.forEach(btn => {
      btn.style.pointerEvents = "none";
    });

    // Tecka zezelena a objevi se fajfka
    dot.classList.add("active");

    // Po animaci prejdeme na dalsi stranku
    setTimeout(() => {
      window.location.href = destination;
    }, 650);
  });
});

// Navrat tlacitkem Zpet: prohlizec vrati stranku z pameti i se zamcenymi
// tlacitky a zelenou teckou - vratime ji do puvodniho stavu.
window.addEventListener("pageshow", function (event) {
  if (!event.persisted) return;
  buttons.forEach(btn => {
    btn.style.pointerEvents = "";
  });
  dot.classList.remove("active");
});
