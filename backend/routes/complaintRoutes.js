const express = require('express');
const { requireAuth, requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const {
  createComplaint,
  listComplaints,
  getComplaintById,
  updateComplaintStatus,
  uploadComplaintImage,
  getComplaintHistory,
  submitFeedback,
} = require('../controllers/complaintController');

const router = express.Router();

router.use(requireAuth);

router.post('/', requireRole('CITIZEN'), upload.single('image'), createComplaint);
router.get('/', listComplaints);
router.get('/:id', getComplaintById);
router.patch('/:id/status', requireRole('ADMIN', 'MUNICIPAL_AUTHORITY', 'FIELD_WORKER', 'VERIFICATION_OFFICER'), updateComplaintStatus);
router.post('/:id/images', upload.single('image'), uploadComplaintImage);
router.get('/:id/history', getComplaintHistory);
router.post('/:id/feedback', requireRole('CITIZEN'), submitFeedback);

module.exports = router;
