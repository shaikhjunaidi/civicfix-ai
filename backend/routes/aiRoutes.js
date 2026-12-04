const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const {
  classifyImageEndpoint,
  analyseDescriptionEndpoint,
  detectDuplicatesEndpoint,
  recommendPriorityEndpoint,
  verifyRepairEndpoint,
} = require('../controllers/aiController');

const router = express.Router();

router.use(requireAuth);

router.post('/classify-image', upload.single('image'), classifyImageEndpoint);
router.post('/analyse-description', analyseDescriptionEndpoint);
router.post('/detect-duplicates', detectDuplicatesEndpoint);
router.post('/recommend-priority', recommendPriorityEndpoint);
router.post('/verify-repair', requireRole('VERIFICATION_OFFICER', 'ADMIN'), verifyRepairEndpoint);

module.exports = router;
