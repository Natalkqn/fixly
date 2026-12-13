const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { autentizovat, vyzadovatRoli, jenSpravce } = require('../middlewares/authMiddleware');

// Ciselniky (cteni muze kdokoli, upravy jen spravce)
router.get('/mistnosti', reportController.getMistnosti);
router.get('/kategorie', reportController.getKategorie);
router.post('/mistnosti', autentizovat, jenSpravce, reportController.addMistnost);
router.delete('/mistnosti/:id', autentizovat, jenSpravce, reportController.deleteMistnost);
router.post('/kategorie', autentizovat, jenSpravce, reportController.addKategorie);
router.delete('/kategorie/:id', autentizovat, jenSpravce, reportController.deleteKategorie);

// Hlaseni (vyzaduji prihlaseni)
router.get('/', autentizovat, reportController.getHlaseni);
router.post('/', autentizovat, reportController.createHlaseni);
router.get('/:id', autentizovat, reportController.getDetail);
router.patch('/:id', autentizovat, reportController.updateHlaseni);         // uprava nahlasovatelem
router.delete('/:id', autentizovat, reportController.withdrawHlaseni);      // stazeni nahlasovatelem
router.post('/:id/potvrzeni', autentizovat, reportController.potvrditOpravu);

// Zmena stavu hlaseni (jen skolnik nebo admin)
router.patch('/:id/stav', autentizovat, vyzadovatRoli('janitor', 'admin'), reportController.updateStav);
// Stav, priorita, prirazeni a termin najednou (jen spravce)
router.patch('/:id/sprava', autentizovat, jenSpravce, reportController.updateSprava);
router.post('/:id/sloucit', autentizovat, jenSpravce, reportController.sloucit);

// "Mam to taky"
router.post('/:id/mam-to-taky', autentizovat, reportController.addMamToTaky);
router.delete('/:id/mam-to-taky', autentizovat, reportController.removeMamToTaky);

// Komentare k hlaseni
router.get('/:id/komentare', autentizovat, reportController.getKomentare);
router.post('/:id/komentare', autentizovat, reportController.addKomentar);

// Interni poznamky (jen spravce)
router.get('/:id/poznamky', autentizovat, jenSpravce, reportController.getPoznamky);
router.post('/:id/poznamky', autentizovat, jenSpravce, reportController.addPoznamka);

module.exports = router;
