const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
require('dotenv').config();

const db = require('./db');
const authRoutes = require('./routes/authRoutes');

const app = express();
const PORT = process.env.PORT || 5000;

const reportRoutes = require('./routes/reportRoutes');

const notificationRoutes = require('./routes/notificationRoutes');


const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'https://getfixly.site',
  'https://www.getfixly.site'
];

app.use(helmet());

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('CORS blokován pro tuto doménu: ' + origin));
    }
  },
  credentials: true
}));

app.use(express.json());



app.use('/api/auth', authRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);

app.get('/api/ping', async (req, res) => {
  try {
    const result = await db.query('SELECT NOW()');
    res.json({ message: 'Backend i Neon fungují!', dbTime: result.rows[0].now });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server běží na portu ${PORT}`);
});