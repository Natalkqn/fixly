const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const { autentizovat, vyzadovatRoli, jenSpravce } = require('../middlewares/authMiddleware');

// Číselníky (čtení může kdokoli, úpravy jen správce)
router.get('/mistnosti', reportController.getMistnosti);
router.get('/kategorie', reportController.getKategorie);
router.post('/mistnosti', autentizovat, jenSpravce, reportController.addMistnost);
router.delete('/mistnosti/:id', autentizovat, jenSpravce, reportController.deleteMistnost);
router.post('/kategorie', autentizovat, jenSpravce, reportController.addKategorie);
router.delete('/kategorie/:id', autentizovat, jenSpravce, reportController.deleteKategorie);

// Hlášení (vyžadují přihlášení)
router.get('/', autentizovat, reportController.getHlaseni);
router.post('/', autentizovat, reportController.createHlaseni);
router.get('/:id', autentizovat, reportController.getDetail);
router.patch('/:id', autentizovat, reportController.updateHlaseni);         // úprava nahlašovatelem
router.delete('/:id', autentizovat, reportController.withdrawHlaseni);      // stažení nahlašovatelem
router.post('/:id/potvrzeni', autentizovat, reportController.potvrditOpravu);

// Změna stavu hlášení (jen školník nebo admin)
router.patch('/:id/stav', autentizovat, vyzadovatRoli('janitor', 'admin'), reportController.updateStav);
// Stav, priorita, přiřazení a termín najednou (jen správce)
router.patch('/:id/sprava', autentizovat, jenSpravce, reportController.updateSprava);
router.post('/:id/sloucit', autentizovat, jenSpravce, reportController.sloucit);

// „Mám to taky"
router.post('/:id/mam-to-taky', autentizovat, reportController.addMamToTaky);
router.delete('/:id/mam-to-taky', autentizovat, reportController.removeMamToTaky);

// Komentáře k hlášení
router.get('/:id/komentare', autentizovat, reportController.getKomentare);
router.post('/:id/komentare', autentizovat, reportController.addKomentar);

// Interní poznámky (jen správce)
router.get('/:id/poznamky', autentizovat, jenSpravce, reportController.getPoznamky);
router.post('/:id/poznamky', autentizovat, jenSpravce, reportController.addPoznamka);

module.exports = router;
