const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Endpoints pro registrace a login
router.post('/register', authController.register);
router.post('/login', authController.login);

module.exports = router;