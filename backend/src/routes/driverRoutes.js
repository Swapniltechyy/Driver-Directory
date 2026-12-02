const express = require('express');
const driverController = require('../controllers/driverController');
const { requireDirectoryAuth } = require('../lib/jwt');

const router = express.Router();

router.get('/drivers', requireDirectoryAuth, driverController.getDrivers);
router.get('/drivers/:id', requireDirectoryAuth, driverController.getDriverById);
router.patch('/drivers/:id/rating', requireDirectoryAuth, driverController.updateRating);

module.exports = router;
