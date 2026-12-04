const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const bootstrapController = require('../controllers/bootstrapController');
const { autentizovat, jenSpravce } = require('../middlewares/authMiddleware');

// Všechna data pro stránku aplikace najednou
router.get('/bootstrap', autentizovat, bootstrapController.bootstrap);

// Živé aktualizace – otisk posledních změn (web se ptá každých pár sekund)
router.get('/verze', autentizovat, bootstrapController.verze);

// Správci
router.get('/spravci', autentizovat, jenSpravce, adminController.getSpravci);
router.delete('/spravci/:id', autentizovat, jenSpravce, adminController.odebratSpravce);

// Oznámení pro celou školu (banner na hlavní stránce)
router.get('/skola/oznameni', autentizovat, adminController.getSkolniOznameni);
router.put('/skola/oznameni', autentizovat, jenSpravce, adminController.ulozitSkolniOznameni);
router.delete('/skola/oznameni', autentizovat, jenSpravce, adminController.smazatSkolniOznameni);

// Žádosti o roli správce
router.get('/zadosti', autentizovat, adminController.getZadosti);
router.post('/zadosti', autentizovat, adminController.podatZadost);
router.delete('/zadosti/moje', autentizovat, adminController.zrusitZadost);
router.patch('/zadosti/:id', autentizovat, jenSpravce, adminController.rozhodnoutZadost);

module.exports = router;
