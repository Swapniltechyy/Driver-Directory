const express = require('express');
const multer = require('multer');
const adminController = require('../controllers/adminController');
const { requireAdminAuth } = require('../lib/jwt');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4 * 1024 * 1024 } });

function handleImportUpload(req, res, next) {
  upload.single('file')(req, res, err => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'File must be 4 MB or smaller' });
    }
    return res.status(400).json({ error: err.message || 'Invalid file upload' });
  });
}

router.post('/signup', adminController.signup);
router.post('/login', adminController.login);

router.use(requireAdminAuth);
router.post('/logout', adminController.logout);
router.get('/me', adminController.me);

router.get('/drivers', adminController.listDrivers);
router.post('/drivers', adminController.createDriver);
router.patch('/drivers/:id', adminController.updateDriver);
router.delete('/drivers/:id', adminController.deleteDriver);

router.post('/cities', adminController.createCity);
router.delete('/cities/:id', adminController.deleteCity);
router.post('/areas', adminController.createArea);
router.delete('/areas/:id', adminController.deleteArea);
router.post('/vehicle-categories', adminController.createVehicleCategory);
router.delete('/vehicle-categories/:id', adminController.deleteVehicleCategory);

router.post('/import', handleImportUpload, adminController.importDrivers);
router.get('/export.xlsx', adminController.exportSpreadsheet);
router.get('/export.csv', adminController.exportCsv);
router.get('/export.pdf', adminController.exportPdf);

module.exports = router;
