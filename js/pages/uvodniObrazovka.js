const buttons = document.querySelectorAll(".btn");
const dot = document.querySelector(".b");

buttons.forEach(button => {
  button.addEventListener("click", function(event) {
    event.preventDefault();

    const destination = this.href;

    // Zabrání opakovanému kliknutí
    buttons.forEach(btn => {
      btn.style.pointerEvents = "none";
    });

    // Tečka zezelená a objeví se fajfka
    dot.classList.add("active");

    // Po animaci přejdeme na další stránku
    setTimeout(() => {
      window.location.href = destination;
    }, 650);
  });
});

// Návrat tlačítkem Zpět: prohlížeč vrátí stránku z paměti i se zamčenými
// tlačítky a zelenou tečkou – vrátíme ji do původního stavu.
window.addEventListener("pageshow", function (event) {
  if (!event.persisted) return;
  buttons.forEach(btn => {
    btn.style.pointerEvents = "";
  });
  dot.classList.remove("active");
});
