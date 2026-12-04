const express = require('express');
const { requireRole } = require('../middleware/auth');
const { upload } = require('../middleware/upload');
const {
  getWorkerTasks,
  updateWorkerTaskStatus,
  submitWorkerCompletion,
} = require('../controllers/workerController');

const router = express.Router();

router.use(requireRole('FIELD_WORKER'));

router.get('/tasks', getWorkerTasks);
router.patch('/tasks/:id/status', upload.single('image'), updateWorkerTaskStatus);
router.post('/tasks/:id/completion', upload.single('image'), submitWorkerCompletion);

module.exports = router;
