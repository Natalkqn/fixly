/* =========================================================
   Fixly â€“ service worker (aplikace na ploĹˇe telefonu)
   - uloĹľĂ­ strĂˇnky do mezipamÄ›ti, takĹľe se aplikace otevĹ™e i bez signĂˇlu
   - zobrazuje upozornÄ›nĂ­ a po klepnutĂ­ na nÄ› otevĹ™e aplikaci

   KdyĹľ zmÄ›nĂ­Ĺˇ soubory aplikace, zvyĹˇ ÄŤĂ­slo verze nĂ­Ĺľe,
   aby si telefony stĂˇhly novou verzi.
   ========================================================= */
const VERSION = "fixly-v17";

const PAGES = [
  "uvodniObrazovka", "prihlasovaciObrazovka", "registraceObrazovka",
  "obnoveniHesla", "odeslanyEmail", "noveHeslo",
  "uzivatelHlavni", "uzivatelSeznam", "uzivatelDetailPoruchy", "uzivatelNahlasitPoruchu",
  "uzivatelOznameni", "uzivatelNastaveni", "ochranaUdaju",
  "spravceHlavni", "spravceSeznam", "spravceDetailPoruchy", "spravceOznameni",
  "spravceStatistiky", "spravceKatalog", "mapaSkoly"
];

/* Styly a skripty jednotlivĂ˝ch strĂˇnek (strĂˇnky bez vlastnĂ­ho souboru tu nejsou) */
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

/* Instalace: stĂˇhne a uloĹľĂ­ soubory aplikace */
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(APP_FILES)).then(() => self.skipWaiting())
  );
});

/* Aktivace: smaĹľe starĂ© verze mezipamÄ›ti */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* StrĂˇnky: hned z mezipamÄ›ti (rychlĂ© pĹ™epĂ­nĂˇnĂ­) a na pozadĂ­ se stĂˇhne
   aktuĂˇlnĂ­ verze pro pĹ™Ă­ĹˇtÄ›. Co v mezipamÄ›ti nenĂ­, jde ze sĂ­tÄ›.
   OstatnĂ­ soubory (styly, skripty, pĂ­sma, ikony): nejdĹ™Ă­v mezipamÄ›ĹĄ.
   Data z backendu (/api/â€¦) se neuklĂˇdajĂ­ nikdy â€“ musĂ­ bĂ˝t vĹľdy ÄŤerstvĂˇ. */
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

/* KlepnutĂ­ na upozornÄ›nĂ­ otevĹ™e aplikaci (nebo pĹ™epne na uĹľ otevĹ™enĂ© okno) */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      if (list.length) return list[0].focus();
      return self.clients.openWindow("index.html");
    })
  );
});

/* SkuteÄŤnĂ© push zprĂˇvy ze serveru (aĹľ bude backend s Web Push) */
self.addEventListener("push", (event) => {
  let msg = { title: "Fixly", body: "MĂˇte novĂ© oznĂˇmenĂ­." };
  try { if (event.data) msg = Object.assign(msg, event.data.json()); } catch (e) {}
  event.waitUntil(self.registration.showNotification(msg.title, {
    body: msg.body,
    icon: "img/icons/icon-192.png",
    badge: "img/icons/icon-192.png"
  }));
});
