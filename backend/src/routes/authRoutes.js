const express = require('express');
const authController = require('../controllers/authController');
const { requireUserAuth } = require('../lib/jwt');

const router = express.Router();

router.post('/signup', authController.signup);
router.post('/login', authController.login);
router.post('/logout', requireUserAuth, authController.logout);
router.get('/me', requireUserAuth, authController.me);

module.exports = router;
