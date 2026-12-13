const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const { autentizovat } = require('../middlewares/authMiddleware');

// Vsechny routy pro oznameni vyzaduji prihlaseni
router.use(autentizovat);

router.get('/', notificationController.getOznameni);
router.get('/neprectene-pocet', notificationController.getPocetNeprectenych);
router.patch('/:id/precteno', notificationController.oznacitJakoPrectene);
router.post('/precteno-vse', notificationController.oznacitVseJakoPrectene);
router.delete('/', notificationController.smazatVse);
router.delete('/:id', notificationController.smazatOznameni);

module.exports = router;
