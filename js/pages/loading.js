const loading = document.getElementById("loading");
const status = document.getElementById("loadingStatus");
const progressFill = document.getElementById("progressFill");
const progressTrack = document.getElementById("progressTrack");

const logo = document.getElementById("fixlyLogo");
const xMark = document.getElementById("xMark");

/* Přihlášený uživatel jde rovnou do aplikace (důležité pro ikonu na ploše),
   ostatní na úvodní obrazovku. Všechny stránky aplikace jsou ve složce pages/. */
let nextPage = "pages/uvodniObrazovka.html";
try {
  const user = JSON.parse(localStorage.getItem("fixlyUser") || "{}");
  /* S backendem musí mít uživatel i platný token (jinak ho pošle na úvod) */
  const hasSession = !Fixly.config.apiUrl || !!Fixly.token.get();
  if (user.loggedIn && hasSession) nextPage = user.role === "spravce" ? "pages/spravceHlavni.html" : "pages/uzivatelHlavni.html";
} catch (e) {}
const LOADING_DURATION = 6500;
const SUCCESS_DISPLAY_TIME = 1500;
const startTime = Date.now();

const stages = [
  {
    progress: 0,
    text: "Připravuji systém pro správu poruch…"
  },
  {
    progress: 25,
    text: "Kontroluji dostupnost služeb…"
  },
  {
    progress: 50,
    text: "Připravuji přehled nahlášených poruch…"
  },
  {
    progress: 75,
    text: "Dokončuji poslední detaily…"
  },
  {
    progress: 100,
    text: "Fixly je připraveno."
  }
];

let currentStage = 0;
let progress = 0;
let lastTime = 0;
let finished = false;
let blinkCount = 0;

function blinkX() {
  if (finished || blinkCount >= 3) return;

  blinkCount++;

  xMark.classList.remove("blink");

  // Restart animace křížku.
  void xMark.offsetWidth;

  xMark.classList.add("blink");
}

function animate(timestamp) {
  if (finished) return;

  if (!lastTime) lastTime = timestamp;

  const delta = Math.min(timestamp - lastTime, 50);
  lastTime = timestamp;

  const elapsed = Date.now() - startTime;
  const rawProgress = Math.min(
    100,
    (elapsed / LOADING_DURATION) * 100
  );

  // Plynulý pohyb ukazatele.
  progress +=
    (rawProgress - progress) *
    (1 - Math.exp(-delta / 180));

  // Postupně zobraz všechny fáze.
  while (
    currentStage < stages.length - 1 &&
    rawProgress >= stages[currentStage + 1].progress
  ) {
    currentStage++;

    status.textContent = stages[currentStage].text;

    // Tři bliknutí během načítání.
    if (currentStage >= 1 && currentStage <= 3) {
      blinkX();
    }
  }

  progressFill.style.width = progress + "%";
  progressTrack.setAttribute(
    "aria-valuenow",
    Math.round(progress)
  );

  if (rawProgress >= 100) {
    finishLoading();
    return;
  }

  requestAnimationFrame(animate);
}

function finishLoading() {
  if (finished) return;
  finished = true;

  // Dokonči progress bar.
  progress = 100;
  progressFill.style.width = "100%";
  progressTrack.setAttribute("aria-valuenow", "100");

  // Zelená barva progress baru.
  loading.classList.add("ready");

  // Finální text.
  status.textContent = "Fixly je připraveno.";

  // Zobraz finální zelenou fajfku.
  logo.classList.add("success");

  // Po krátkém zvětšení se fajfka ustálí.
  setTimeout(() => {
    logo.classList.add("settled");
  }, 450);

  // Nech uživatele fajfku vidět a pak přejdi dál.
  setTimeout(() => {
    window.location.href = nextPage;
  }, SUCCESS_DISPLAY_TIME);
}

requestAnimationFrame(animate);
