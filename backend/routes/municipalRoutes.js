const express = require('express');
const { requireRole } = require('../middleware/auth');
const {
  getMunicipalDashboard,
  assignDepartmentWorker,
  escalateDepartmentComplaint,
} = require('../controllers/municipalController');

const router = express.Router();

router.use(requireRole('MUNICIPAL_AUTHORITY'));

router.get('/dashboard', getMunicipalDashboard);
router.post('/complaints/:id/assign-worker', assignDepartmentWorker);
router.post('/complaints/:id/escalate', escalateDepartmentComplaint);

module.exports = router;
