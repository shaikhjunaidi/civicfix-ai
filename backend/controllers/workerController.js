const fs = require('fs');
const path = require('path');
const {
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  AiAnalysisResult,
  User,
} = require('../models');
const { verifyImageMagicBytes } = require('../middleware/upload');
const { verifyRepair } = require('../services/aiClient');
const { createNotification } = require('../utils/audit');
const { isValidObjectId, sanitizeText } = require('../utils/validate');

async function getWorkerTasks(req, res, next) {
  try {
    const tasks = await Complaint.find({ assignedWorkerId: req.user._id })
      .populate('categoryId', 'name slug')
      .populate('assignedDepartmentId', 'name code')
      .sort({ isOverdue: -1, priority: 1, createdAt: -1 })
      .lean();

    const ids = tasks.map((t) => t._id);
    const [images, updates] = await Promise.all([
      ComplaintImage.find({ complaintId: { $in: ids } }).lean(),
      ComplaintUpdate.find({ complaintId: { $in: ids } })
        .populate('updatedBy', 'fullName role')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const imgMap = {};
    for (const img of images) {
      const k = String(img.complaintId);
      if (!imgMap[k]) imgMap[k] = [];
      imgMap[k].push(img);
    }

    const updMap = {};
    for (const u of updates) {
      const k = String(u.complaintId);
      if (!updMap[k]) updMap[k] = [];
      updMap[k].push(u);
    }

    return res.json({
      success: true,
      tasks: tasks.map((t) => ({
        ...t,
        images: imgMap[String(t._id)] || [],
        updates: updMap[String(t._id)] || [],
      })),
    });
  } catch (err) {
    return next(err);
  }
}

async function updateWorkerTaskStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid task ID.' });

    const complaint = await Complaint.findOne({ _id: id, assignedWorkerId: req.user._id });
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Assigned task not found.' });
    }

    if (req.file && !verifyImageMagicBytes(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Invalid image file signature.' });
    }

    const requestedStatus = String(req.body.status || 'IN_PROGRESS').toUpperCase();
    if (!['IN_PROGRESS', 'AWAITING_VERIFICATION'].includes(requestedStatus)) {
      return res.status(400).json({ success: false, message: 'Workers may only set IN_PROGRESS or AWAITING_VERIFICATION.' });
    }

    const remarks = sanitizeText(req.body.remarks || '', 600);
    const prevStatus = complaint.status;
    complaint.status = requestedStatus;
    await complaint.save();

    if (req.file) {
      await ComplaintImage.create({
        complaintId: complaint._id,
        uploadedBy: req.user._id,
        imageType: 'PROGRESS',
        filePath: `/uploads/${req.file.filename}`,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSizeBytes: req.file.size,
      });
    }

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: requestedStatus,
      comment: remarks || `Field worker updated status to ${requestedStatus}.`,
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Work In Progress: ${complaint.complaintCode}`,
      message: remarks || `Field team updated status to ${requestedStatus}.`,
      type: 'STATUS',
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

async function submitWorkerCompletion(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid task ID.' });

    const complaint = await Complaint.findOne({ _id: id, assignedWorkerId: req.user._id }).populate('categoryId', 'name');
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Assigned task not found.' });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'After-repair photograph is required for completion.' });
    }
    if (!verifyImageMagicBytes(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Invalid image file signature.' });
    }

    const remarks = sanitizeText(req.body.remarks || '', 800);
    if (!remarks || remarks.length < 5) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Completion remarks (min 5 chars) are required.' });
    }

    const afterImage = await ComplaintImage.create({
      complaintId: complaint._id,
      uploadedBy: req.user._id,
      imageType: 'AFTER_REPAIR',
      filePath: `/uploads/${req.file.filename}`,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSizeBytes: req.file.size,
    });

    const prevStatus = complaint.status;
    complaint.status = 'AWAITING_VERIFICATION';
    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'AWAITING_VERIFICATION',
      comment: `Completion submitted by ${req.user.fullName}: ${remarks}`,
      isPublic: true,
    });

    // Run AI repair verification pre-comparison if an original image exists
    const originalImg = await ComplaintImage.findOne({
      complaintId: complaint._id,
      imageType: 'ORIGINAL',
    }).sort({ createdAt: 1 });

    let aiVerification = null;
    if (originalImg) {
      const beforeAbs = path.resolve(__dirname, '..', originalImg.filePath.replace(/^\//, ''));
      const afterAbs = path.resolve(req.file.path);
      aiVerification = await verifyRepair({
        before_image_path: beforeAbs,
        after_image_path: afterAbs,
        category: complaint.categoryId?.name || '',
        completion_remarks: remarks,
      });

      await AiAnalysisResult.create({
        complaintId: complaint._id,
        analysisType: 'REPAIR_VERIFICATION',
        modelName: aiVerification.model_name || 'OpenCV-Verifier',
        isFallback: Boolean(aiVerification.is_fallback),
        confidence: aiVerification.similarity_score || null,
        resultPayload: aiVerification,
      });
    }

    // Notify verification officers
    const officers = await User.find({ role: 'VERIFICATION_OFFICER', isActive: true }).select('_id').lean();
    for (const officer of officers) {
      await createNotification({
        userId: officer._id,
        complaintId: complaint._id,
        title: `Ready for Verification: ${complaint.complaintCode}`,
        message: `Field worker submitted repair evidence for "${complaint.title}".`,
        type: 'VERIFICATION',
      });
    }

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Repair Submitted: ${complaint.complaintCode}`,
      message: `Repair work on "${complaint.title}" is now awaiting verification.`,
      type: 'STATUS',
    });

    return res.json({
      success: true,
      complaint,
      afterImage,
      aiVerification,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getWorkerTasks, updateWorkerTaskStatus, submitWorkerCompletion };
