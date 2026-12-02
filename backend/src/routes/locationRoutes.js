const express = require('express');
const locationController = require('../controllers/locationController');
const { requireDirectoryAuth } = require('../lib/jwt');

const router = express.Router();

router.get('/cities', requireDirectoryAuth, locationController.getCities);
router.get('/areas', requireDirectoryAuth, locationController.getAreas);
router.get('/vehicle-categories', requireDirectoryAuth, locationController.getVehicleCategories);
router.get('/categories', requireDirectoryAuth, locationController.getCategories);

module.exports = router;
