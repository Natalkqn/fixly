/* =========================================================
   Fixly – service worker (aplikace na ploše telefonu)
   - uloží stránky do mezipaměti, takže se aplikace otevře i bez signálu
   - zobrazuje upozornění a po klepnutí na ně otevře aplikaci

   Když změníš soubory aplikace, zvyš číslo verze níže,
   aby si telefony stáhly novou verzi.
   ========================================================= */
const VERSION = "fixly-v20";

const PAGES = [
  "uvodniObrazovka", "prihlasovaciObrazovka", "registraceObrazovka",
  "obnoveniHesla", "odeslanyEmail", "noveHeslo",
  "uzivatelHlavni", "uzivatelSeznam", "uzivatelDetailPoruchy", "uzivatelNahlasitPoruchu",
  "uzivatelOznameni", "uzivatelNastaveni", "ochranaUdaju",
  "spravceHlavni", "spravceSeznam", "spravceDetailPoruchy", "spravceOznameni",
  "spravceStatistiky", "spravceKatalog", "mapaSkoly"
];

/* Styly a skripty jednotlivých stránek (stránky bez vlastního souboru tu nejsou) */
const PAGE_CSS = [
  "loading", "heslo", "prihlasovaciObrazovka", "registraceObrazovka", "uvodniObrazovka",
  "uzivatelHlavni", "uzivatelSeznam", "uzivatelDetailPoruchy", "uzivatelNahlasitPoruchu", "uzivatelNastaveni",
  "spravceHlavni", "spravceSeznam", "spravceDetailPoruchy", "spravceStatistiky", "spravceKatalog", "ochranaUdaju", "mapaSkoly"
];
const PAGE_JS = [
  "loading", "noveHeslo", "obnoveniHesla", "odeslanyEmail",
  "prihlasovaciObrazovka", "registraceObrazovka", "uvodniObrazovka",
  "uzivatelHlavni", "uzivatelSeznam", "uzivatelDetailPoruchy", "uzivatelNahlasitPoruchu", "uzivatelNastaveni",
  "spravceHlavni", "spravceSeznam", "spravceDetailPoruchy", "spravceStatistiky", "spravceKatalog", "ochranaUdaju", "mapaSkoly"
];

const APP_FILES = [
  "index.html",
  ...PAGES.map((p) => "pages/" + p + ".html"),
  "css/main.css", "css/desktop.css", "css/auth-dark.css", "css/oznameni.css",
  ...PAGE_CSS.map((p) => "css/pages/" + p + ".css"),
  "js/core.js", "js/data.js", "js/server.js", "js/oznameni.js",
  ...PAGE_JS.map((p) => "js/pages/" + p + ".js"),
  "manifest.webmanifest", "img/icons/icon-192.png", "img/icons/icon-512.png", "img/icons/apple-touch-icon.png"
];

/* Instalace: stáhne a uloží soubory aplikace */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(APP_FILES)).then(() => self.skipWaiting())
  );
});

/* Aktivace: smaže staré verze mezipaměti */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Stránky: hned z mezipaměti (rychlé přepínání) a na pozadí se stáhne
   aktuální verze pro příště. Co v mezipaměti není, jde ze sítě.
   Ostatní soubory (styly, skripty, písma, ikony): nejdřív mezipaměť.
   Data z backendu (/api/…) se neukládají nikdy – musí být vždy čerstvá. */
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (new URL(req.url).pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    const network = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((cache) => cache.put(req, copy));
      }
      return res;
    });
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((hit) => {
        if (hit) {
          event.waitUntil(network.catch(() => {}));
          return hit;
        }
        return network.catch(() => caches.match("index.html"));
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok && (req.url.startsWith(self.location.origin) || /fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(req.url))) {
        const copy = res.clone();
        caches.open(VERSION).then((cache) => cache.put(req, copy));
      }
      return res;
    }))
  );
});

/* Klepnutí na upozornění otevře aplikaci (nebo přepne na už otevřené okno) */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (list.length) return list[0].focus();
      return self.clients.openWindow("index.html");
    })
  );
});

/* Skutečné push zprávy ze serveru (až bude backend s Web Push) */
self.addEventListener("push", (event) => {
  let msg = { title: "Fixly", body: "Máte nové oznámení." };
  try { if (event.data) msg = Object.assign(msg, event.data.json()); } catch (e) {}
  event.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body,
    icon: "img/icons/icon-192.png",
    badge: "img/icons/icon-192.png"
  }));
});
