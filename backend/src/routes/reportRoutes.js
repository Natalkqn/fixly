const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { autentizovat, vyzadovatRoli } = require('../middlewares/authMiddleware');

// Číselníky
router.get('/mistnosti', reportController.getMistnosti);
router.get('/kategorie', reportController.getKategorie);

// Hlášení (vyžadují přihlášení)
router.get('/', autentizovat, reportController.getHlaseni);
router.post('/', autentizovat, reportController.createHlaseni);

// Změna stavu hlášení (jen školník nebo admin)
router.patch('/:id/stav', autentizovat, vyzadovatRoli('janitor', 'admin'), reportController.updateStav);

// Komentáře k hlášení
router.get('/:id/komentare', autentizovat, reportController.getKomentare);
router.post('/:id/komentare', autentizovat, reportController.addKomentar);

module.exports = router;