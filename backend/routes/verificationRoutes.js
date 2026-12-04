const express = require('express');
const { requireRole } = require('../middleware/auth');
const {
  getPendingVerifications,
  approveVerification,
  rejectVerification,
} = require('../controllers/verificationController');

const router = express.Router();

router.use(requireRole('VERIFICATION_OFFICER'));

router.get('/pending', getPendingVerifications);
router.post('/:id/approve', approveVerification);
router.post('/:id/reject', rejectVerification);

module.exports = router;
