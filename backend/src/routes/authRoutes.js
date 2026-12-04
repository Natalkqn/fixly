const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { autentizovat } = require('../middlewares/authMiddleware');

// Endpoints pro registrace a login
router.post('/register', authController.register);
router.post('/login', authController.login);

// Obnova zapomenutého hesla (bez přihlášení)
router.post('/zapomenute-heslo', authController.zapomenuteHeslo);
router.post('/obnova-hesla/overit', authController.overitObnovu);
router.post('/obnova-hesla', authController.obnovitHeslo);

// Můj profil a změna hesla
router.get('/me', autentizovat, authController.getMe);
router.patch('/me', autentizovat, authController.updateMe);
router.post('/heslo', autentizovat, authController.changePassword);

module.exports = router;
