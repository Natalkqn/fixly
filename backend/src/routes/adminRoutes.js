const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const bootstrapController = require('../controllers/bootstrapController');
const { autentizovat, jenSpravce } = require('../middlewares/authMiddleware');

// Vsechna data pro stranku aplikace najednou
router.get('/bootstrap', autentizovat, bootstrapController.bootstrap);

// Zive aktualizace - otisk poslednich zmen (web se pta kazdych par sekund)
router.get('/verze', autentizovat, bootstrapController.verze);

// Spravci
router.get('/spravci', autentizovat, jenSpravce, adminController.getSpravci);
router.delete('/spravci/:id', autentizovat, jenSpravce, adminController.odebratSpravce);

// Oznameni pro celou skolu (banner na hlavni strance)
router.get('/skola/oznameni', autentizovat, adminController.getSkolniOznameni);
router.put('/skola/oznameni', autentizovat, jenSpravce, adminController.ulozitSkolniOznameni);
router.delete('/skola/oznameni', autentizovat, jenSpravce, adminController.smazatSkolniOznameni);

// Zadosti o roli spravce
router.get('/zadosti', autentizovat, adminController.getZadosti);
router.post('/zadosti', autentizovat, adminController.podatZadost);
router.delete('/zadosti/moje', autentizovat, adminController.zrusitZadost);
router.patch('/zadosti/:id', autentizovat, jenSpravce, adminController.rozhodnoutZadost);

module.exports = router;
