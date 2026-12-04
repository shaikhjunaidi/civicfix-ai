const express = require('express');
const { requireRole } = require('../middleware/auth');
const {
  getAdminDashboard,
  getAdminComplaints,
  approveComplaint,
  assignComplaint,
  rejectComplaint,
  mergeDuplicateComplaint,
  overridePriority,
  listEscalations,
  upsertEscalationRule,
  triggerEscalationCheck,
  listUsers,
  createStaffUser,
  updateUserAccount,
  listMeta,
  upsertCategory,
} = require('../controllers/adminController');

const router = express.Router();

router.use(requireRole('ADMIN'));

router.get('/dashboard', getAdminDashboard);
router.get('/complaints', getAdminComplaints);
router.post('/complaints/:id/approve', approveComplaint);
router.post('/complaints/:id/assign', assignComplaint);
router.post('/complaints/:id/reject', rejectComplaint);
router.post('/complaints/:id/merge', mergeDuplicateComplaint);
router.patch('/complaints/:id/priority', overridePriority);

router.get('/escalations', listEscalations);
router.post('/escalation-rules', upsertEscalationRule);
router.patch('/escalation-rules/:id', upsertEscalationRule);
router.post('/escalations/run', triggerEscalationCheck);

router.get('/users', listUsers);
router.post('/users', createStaffUser);
router.patch('/users/:id', updateUserAccount);

router.get('/meta', listMeta);
router.post('/categories', upsertCategory);
router.patch('/categories/:id', upsertCategory);

module.exports = router;
