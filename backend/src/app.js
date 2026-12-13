const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

if (!process.env.JWT_SECRET) {
  console.error('Chybí JWT_SECRET v souboru .env (viz .env.example).');
  process.exit(1);
}

const db = require('./db');
const authRoutes = require('./routes/authRoutes');
const reportRoutes = require('./routes/reportRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const adminRoutes = require('./routes/adminRoutes');
const { jePovolenyWeb, ApiChyba } = require('./utils/pomocne');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(helmet());

/* Odkud smi web volat API - seznam je v utils/pomocne.js (POVOLENE_WEBY),
   dalsi adresy jdou pridat v .env (CORS_ORIGINS) */
app.use(cors({
  origin: function (origin, callback) {
    if (!origin || jePovolenyWeb(origin)) {
      callback(null, true);
    } else {
      callback(new Error('CORS blokován pro tuto doménu: ' + origin));
    }
  },
  credentials: true
}));

// Vetsi limit kvuli fotkam zavad (posilaji se jako text)
app.use(express.json({ limit: '8mb' }));

/* Odpovedi API (osobni a porad se menici data) si prohlizec neuklada.
   Jinak by po tlacitku Zpet ukazal stara data, napr. uz prectene oznameni jako neprectene. */
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});


app.use('/api/auth', authRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api', adminRoutes);

app.get('/api/ping', async (req, res) => {
  const result = await db.query('SELECT NOW()');
  res.json({ message: 'Backend i Neon fungují!', dbTime: result.rows[0].now });
});

// Neznama adresa
app.use((req, res) => {
  res.status(404).json({ error: 'Tato adresa API neexistuje.' });
});

/* Chyby z controlleru - na jednom miste.
   ApiChyba ma vlastni kod a text pro uzivatele, ostatni chyby
   se zapisou do konzole a uzivatel dostane obecnou hlasku. */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Posíláte příliš velká data (nejspíš fotku).' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Neplatná data.' });
  }
  if (err instanceof ApiChyba || (err.status && err.status < 500)) {
    return res.status(err.status).json({ error: err.message });
  }
  console.error(err);
  res.status(500).json({ error: 'Chyba serveru. Zkuste to prosím znovu.' });
});

/* Server se spusti jen pri `npm start` / `npm run dev`
   (testy si app nactou bez spusteni) */
if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server běží na portu ${PORT}`);
  });
}

module.exports = app;
