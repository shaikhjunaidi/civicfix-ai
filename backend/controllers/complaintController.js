const fs = require('fs');
const path = require('path');
const {
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  Category,
  Department,
  DuplicateComplaint,
  AiAnalysisResult,
  Feedback,
  Verification,
  EscalationHistory,
  User,
} = require('../models');
const { verifyImageMagicBytes } = require('../middleware/upload');
const {
  classifyImage,
  analyseDescription,
  detectDuplicates,
  recommendPriority,
} = require('../services/aiClient');
const { createNotification, logAudit } = require('../utils/audit');
const { isValidObjectId, sanitizeText, derivePublicAreaLabel } = require('../utils/validate');

async function generateComplaintCode() {
  const year = new Date().getFullYear();
  const count = await Complaint.countDocuments();
  const seq = String(count + 1).padStart(4, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `CFX-${year}-${seq}-${rand}`;
}

async function createComplaint(req, res, next) {
  try {
    const title = sanitizeText(req.body.title, 180);
    const description = sanitizeText(req.body.description, 3000);
    const address = sanitizeText(req.body.address, 255);
    const latitude = Number(req.body.latitude);
    const longitude = Number(req.body.longitude);
    const reportedSeverity = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(
      String(req.body.reportedSeverity || '').toUpperCase()
    )
      ? String(req.body.reportedSeverity).toUpperCase()
      : 'MEDIUM';

    if (!title || title.length < 4) {
      return res.status(400).json({ success: false, message: 'Title must be at least 4 characters.' });
    }
    if (!description || description.length < 10) {
      return res.status(400).json({ success: false, message: 'Description must be at least 10 characters.' });
    }
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return res.status(400).json({ success: false, message: 'Valid latitude and longitude coordinates are required.' });
    }
    if (!address) {
      return res.status(400).json({ success: false, message: 'Location address or landmark is required.' });
    }

    if (req.file && !verifyImageMagicBytes(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Invalid image file signature.' });
    }

    // Resolve category (citizen choice or ID)
    let category = null;
    if (req.body.categoryId && isValidObjectId(req.body.categoryId)) {
      category = await Category.findById(req.body.categoryId);
    } else if (req.body.categoryName) {
      category = await Category.findOne({ name: sanitizeText(req.body.categoryName, 100) });
    }

    // Run AI Image Classification if photo uploaded
    let imgAi = null;
    if (req.file) {
      imgAi = await classifyImage(req.file.path);
    }

    // Run AI Description Analysis
    const nlpAi = await analyseDescription({ title, description, address });

    if (!category) {
      const targetName = imgAi?.predicted_category || nlpAi?.problem_type || 'Other Infrastructure Damage';
      category =
        (await Category.findOne({ name: targetName })) ||
        (await Category.findOne({ isActive: true }));
    }

    if (!category) {
      return res.status(400).json({ success: false, message: 'No active complaint categories configured.' });
    }

    // Find nearby open complaints for duplicate detection
    const recentCandidates = await Complaint.find({
      status: { $nin: ['MERGED', 'REJECTED'] },
    })
      .populate('categoryId', 'name')
      .sort({ createdAt: -1 })
      .limit(40)
      .lean();

    const candidateImages = await ComplaintImage.find({
      complaintId: { $in: recentCandidates.map((c) => c._id) },
      imageType: 'ORIGINAL',
    }).lean();
    const imgByComplaint = {};
    for (const ci of candidateImages) {
      if (!imgByComplaint[String(ci.complaintId)]) {
        imgByComplaint[String(ci.complaintId)] = ci;
      }
    }

    const dupResult = await detectDuplicates({
      title,
      description,
      category: category.name,
      latitude,
      longitude,
      image_path: req.file ? path.resolve(req.file.path) : null,
      perceptual_hash: imgAi?.perceptual_hash || null,
      candidates: recentCandidates.map((c) => ({
        id: String(c._id),
        complaint_code: c.complaintCode,
        title: c.title,
        description: c.description,
        category: c.categoryId?.name || 'Other Infrastructure Damage',
        latitude: c.latitude,
        longitude: c.longitude,
        created_at: new Date(c.createdAt).toISOString(),
        image_path: imgByComplaint[String(c._id)]
          ? path.resolve(__dirname, '..', imgByComplaint[String(c._id)].filePath.replace(/^\//, ''))
          : null,
        perceptual_hash: imgByComplaint[String(c._id)]?.perceptualHash || null,
      })),
      max_distance_meters: 350,
    });

    const priorityAi = await recommendPriority({
      category: category.name,
      description,
      reported_severity: reportedSeverity,
      address,
      similar_count: dupResult?.matches?.length || 0,
      image_confidence: imgAi?.confidence || null,
      image_severity_hint: imgAi?.visual_severity_hint || null,
    });

    const complaintCode = await generateComplaintCode();
    const publicAreaLabel = derivePublicAreaLabel(address);
    const deadlineHours = category.slaHours || 72;
    const resolutionDeadline = new Date(Date.now() + deadlineHours * 3600 * 1000);

    const complaint = await Complaint.create({
      complaintCode,
      citizenId: req.user._id,
      categoryId: category._id,
      title,
      description,
      latitude,
      longitude,
      location: { type: 'Point', coordinates: [longitude, latitude] },
      address,
      publicAreaLabel,
      reportedSeverity,
      aiPredictedCategory: imgAi?.predicted_category || nlpAi?.problem_type || category.name,
      aiConfidence: imgAi?.confidence || nlpAi?.confidence || 0.5,
      aiSummary: nlpAi?.structured_summary || '',
      priority: priorityAi?.recommended_priority || category.defaultPriority || 'MEDIUM',
      status: 'SUBMITTED',
      assignedDepartmentId: category.defaultDepartmentId || null,
      resolutionDeadline,
    });

    let savedImage = null;
    if (req.file) {
      savedImage = await ComplaintImage.create({
        complaintId: complaint._id,
        uploadedBy: req.user._id,
        imageType: 'ORIGINAL',
        filePath: `/uploads/${req.file.filename}`,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSizeBytes: req.file.size,
        perceptualHash: imgAi?.perceptual_hash || null,
      });
    }

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: null,
      newStatus: 'SUBMITTED',
      comment: 'Complaint submitted by citizen with AI pre-analysis.',
      isPublic: true,
    });

    const aiLogs = [
      {
        complaintId: complaint._id,
        analysisType: 'DESCRIPTION_NLP',
        modelName: nlpAi.model_name || 'CivicFix-NLP',
        isFallback: Boolean(nlpAi.is_fallback),
        confidence: nlpAi.confidence || null,
        resultPayload: nlpAi,
      },
      {
        complaintId: complaint._id,
        analysisType: 'PRIORITY_SCORE',
        modelName: priorityAi.model_name || 'CivicFix-Priority',
        isFallback: Boolean(priorityAi.is_fallback),
        confidence: null,
        resultPayload: priorityAi,
      },
    ];
    if (imgAi) {
      aiLogs.push({
        complaintId: complaint._id,
        analysisType: 'IMAGE_CLASSIFICATION',
        modelName: imgAi.model_name || 'OpenCV-Classifier',
        isFallback: Boolean(imgAi.is_fallback),
        confidence: imgAi.confidence || null,
        resultPayload: imgAi,
      });
    }
    await AiAnalysisResult.insertMany(aiLogs);

    if (dupResult?.matches?.length) {
      for (const m of dupResult.matches) {
        if (isValidObjectId(m.candidate_id)) {
          await DuplicateComplaint.updateOne(
            { sourceComplaintId: complaint._id, targetComplaintId: m.candidate_id },
            {
              $setOnInsert: {
                geoDistanceMeters: m.geo_distance_meters,
                textSimilarity: m.text_similarity,
                imageSimilarity: m.image_similarity,
                overallScore: m.overall_score,
                status: 'DETECTED',
              },
            },
            { upsert: true }
          );
        }
      }
    }

    // Notify Admins of new intake
    const admins = await User.find({ role: 'ADMIN', isActive: true }).select('_id').lean();
    for (const admin of admins) {
      await createNotification({
        userId: admin._id,
        complaintId: complaint._id,
        title: `New Complaint ${complaint.complaintCode}`,
        message: `${category.name} (${complaint.priority}) reported in ${publicAreaLabel}.`,
        type: 'STATUS',
      });
    }

    const populated = await Complaint.findById(complaint._id)
      .populate('categoryId', 'name slug iconName')
      .populate('assignedDepartmentId', 'name code');

    return res.status(201).json({
      success: true,
      complaint: populated,
      image: savedImage,
      ai: {
        imageClassification: imgAi,
        descriptionAnalysis: nlpAi,
        priorityRecommendation: priorityAi,
        potentialDuplicates: dupResult?.matches || [],
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function listComplaints(req, res, next) {
  try {
    const { status, priority, categoryId, scope } = req.query;
    const filter = {};

    if (status) filter.status = String(status).toUpperCase();
    if (priority) filter.priority = String(priority).toUpperCase();
    if (categoryId && isValidObjectId(categoryId)) filter.categoryId = categoryId;

    // Anonymized community map view (no citizen private info or exact residential address)
    if (scope === 'community') {
      filter.status = filter.status || { $nin: ['REJECTED', 'MERGED'] };
      const items = await Complaint.find(filter)
        .select('complaintCode title categoryId status priority latitude longitude publicAreaLabel createdAt')
        .populate('categoryId', 'name slug iconName')
        .sort({ createdAt: -1 })
        .limit(150)
        .lean();
      return res.json({ success: true, complaints: items });
    }

    // Strict role-based isolation
    if (req.user.role === 'CITIZEN') {
      filter.citizenId = req.user._id;
    } else if (req.user.role === 'FIELD_WORKER') {
      filter.assignedWorkerId = req.user._id;
    } else if (req.user.role === 'MUNICIPAL_AUTHORITY') {
      if (!req.user.departmentId) {
        return res.json({ success: true, complaints: [] });
      }
      filter.assignedDepartmentId = req.user.departmentId._id || req.user.departmentId;
    }

    const complaints = await Complaint.find(filter)
      .populate('categoryId', 'name slug iconName')
      .populate('assignedDepartmentId', 'name code')
      .populate('assignedWorkerId', 'fullName email phone')
      .populate('citizenId', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const complaintIds = complaints.map((c) => c._id);
    const images = await ComplaintImage.find({ complaintId: { $in: complaintIds } }).lean();
    const imagesByComplaint = {};
    for (const img of images) {
      const k = String(img.complaintId);
      if (!imagesByComplaint[k]) imagesByComplaint[k] = [];
      imagesByComplaint[k].push(img);
    }

    const enriched = complaints.map((c) => ({
      ...c,
      images: imagesByComplaint[String(c._id)] || [],
    }));

    return res.json({ success: true, complaints: enriched });
  } catch (err) {
    return next(err);
  }
}

async function getComplaintById(req, res, next) {
  try {
    const { id } = req.params;
    const query = isValidObjectId(id) ? { _id: id } : { complaintCode: id };
    const complaint = await Complaint.findOne(query)
      .populate('categoryId', 'name slug iconName slaHours')
      .populate('assignedDepartmentId', 'name code contactEmail')
      .populate('assignedWorkerId', 'fullName phone email')
      .populate('citizenId', 'fullName email phone');

    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    // Enforce strict access control
    if (req.user.role === 'CITIZEN' && String(complaint.citizenId._id) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied to another citizen\'s complaint.' });
    }
    if (
      req.user.role === 'FIELD_WORKER' &&
      (!complaint.assignedWorkerId || String(complaint.assignedWorkerId._id) !== String(req.user._id))
    ) {
      return res.status(403).json({ success: false, message: 'Field workers can only view assigned tasks.' });
    }
    if (
      req.user.role === 'MUNICIPAL_AUTHORITY' &&
      (!complaint.assignedDepartmentId ||
        String(complaint.assignedDepartmentId._id) !== String(req.user.departmentId?._id || req.user.departmentId))
    ) {
      return res.status(403).json({ success: false, message: 'Complaint belongs to another department.' });
    }

    const [images, updates, aiResults, verifications, escalations, feedback, duplicates] = await Promise.all([
      ComplaintImage.find({ complaintId: complaint._id }).sort({ createdAt: 1 }).lean(),
      ComplaintUpdate.find({ complaintId: complaint._id })
        .populate('updatedBy', 'fullName role')
        .sort({ createdAt: 1 })
        .lean(),
      AiAnalysisResult.find({ complaintId: complaint._id }).sort({ createdAt: -1 }).lean(),
      Verification.find({ complaintId: complaint._id })
        .populate('officerId', 'fullName')
        .sort({ createdAt: -1 })
        .lean(),
      EscalationHistory.find({ complaintId: complaint._id }).sort({ createdAt: -1 }).lean(),
      Feedback.find({ complaintId: complaint._id }).sort({ createdAt: -1 }).lean(),
      DuplicateComplaint.find({ sourceComplaintId: complaint._id })
        .populate('targetComplaintId', 'complaintCode title status publicAreaLabel')
        .lean(),
    ]);

    return res.json({
      success: true,
      complaint,
      images,
      history: updates,
      aiResults,
      verifications,
      escalations,
      feedback,
      duplicates,
    });
  } catch (err) {
    return next(err);
  }
}

async function updateComplaintStatus(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    const newStatus = String(req.body.status || '').toUpperCase();
    const comment = sanitizeText(req.body.comment || '', 500);

    if (!Complaint.STATUSES.includes(newStatus)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint status.' });
    }

    // Role authorization for status updates
    if (req.user.role === 'CITIZEN') {
      return res.status(403).json({ success: false, message: 'Citizens cannot directly mutate complaint status.' });
    }
    if (
      req.user.role === 'FIELD_WORKER' &&
      (!['IN_PROGRESS', 'AWAITING_VERIFICATION'].includes(newStatus) ||
        String(complaint.assignedWorkerId) !== String(req.user._id))
    ) {
      return res.status(403).json({ success: false, message: 'Unauthorized status change for field worker.' });
    }
    if (req.user.role === 'VERIFICATION_OFFICER' && !['RESOLVED', 'RETURNED_FOR_REWORK', 'REJECTED'].includes(newStatus)) {
      return res.status(403).json({ success: false, message: 'Verification officer may only approve or return repairs.' });
    }

    const prevStatus = complaint.status;
    complaint.status = newStatus;
    if (newStatus === 'RESOLVED') {
      complaint.resolvedAt = new Date();
      complaint.isOverdue = false;
    }
    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus,
      comment: comment || `Status changed from ${prevStatus} to ${newStatus}.`,
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Status Update: ${complaint.complaintCode}`,
      message: `Your complaint "${complaint.title}" moved to ${newStatus}.`,
      type: 'STATUS',
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

async function uploadComplaintImage(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Image file is required.' });
    }
    if (!verifyImageMagicBytes(req.file.path)) {
      fs.unlinkSync(req.file.path);
      return res.status(400).json({ success: false, message: 'Invalid image file signature.' });
    }

    const imageType = ['ORIGINAL', 'PROGRESS', 'AFTER_REPAIR'].includes(req.body.imageType)
      ? req.body.imageType
      : 'PROGRESS';

    if (
      req.user.role === 'CITIZEN' &&
      (String(complaint.citizenId) !== String(req.user._id) || imageType !== 'ORIGINAL')
    ) {
      fs.unlinkSync(req.file.path);
      return res.status(403).json({ success: false, message: 'Unauthorized image upload.' });
    }
    if (
      req.user.role === 'FIELD_WORKER' &&
      String(complaint.assignedWorkerId) !== String(req.user._id)
    ) {
      fs.unlinkSync(req.file.path);
      return res.status(403).json({ success: false, message: 'Not assigned to this task.' });
    }

    const imgDoc = await ComplaintImage.create({
      complaintId: complaint._id,
      uploadedBy: req.user._id,
      imageType,
      filePath: `/uploads/${req.file.filename}`,
      originalFilename: req.file.originalname,
      mimeType: req.file.mimetype,
      fileSizeBytes: req.file.size,
    });

    return res.status(201).json({ success: true, image: imgDoc });
  } catch (err) {
    return next(err);
  }
}

async function getComplaintHistory(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    const complaint = await Complaint.findById(id).lean();
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    if (req.user.role === 'CITIZEN' && String(complaint.citizenId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const history = await ComplaintUpdate.find({ complaintId: id })
      .populate('updatedBy', 'fullName role')
      .sort({ createdAt: 1 })
      .lean();
    return res.json({ success: true, history });
  } catch (err) {
    return next(err);
  }
}

async function submitFeedback(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    const complaint = await Complaint.findById(id);
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }
    if (String(complaint.citizenId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Only the reporting citizen may submit feedback.' });
    }
    if (complaint.status !== 'RESOLVED') {
      return res.status(400).json({ success: false, message: 'Feedback or dispute is available after resolution.' });
    }

    const rating = Number(req.body.rating);
    const comment = sanitizeText(req.body.comment || '', 800);
    const isReopenRequested = Boolean(req.body.isReopenRequested);

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5.' });
    }

    const fb = await Feedback.create({
      complaintId: complaint._id,
      citizenId: req.user._id,
      rating,
      comment,
      isReopenRequested,
    });

    if (isReopenRequested) {
      complaint.status = 'RETURNED_FOR_REWORK';
      complaint.resolvedAt = null;
      await complaint.save();

      await ComplaintUpdate.create({
        complaintId: complaint._id,
        updatedBy: req.user._id,
        previousStatus: 'RESOLVED',
        newStatus: 'RETURNED_FOR_REWORK',
        comment: `Citizen disputed resolution and requested reopen: ${comment || 'Issue persists.'}`,
        isPublic: true,
      });

      const admins = await User.find({ role: 'ADMIN', isActive: true }).select('_id').lean();
      for (const a of admins) {
        await createNotification({
          userId: a._id,
          complaintId: complaint._id,
          title: `Dispute Reopened: ${complaint.complaintCode}`,
          message: `Citizen requested reopening of "${complaint.title}".`,
          type: 'STATUS',
        });
      }
      await logAudit({
        actorId: req.user._id,
        action: 'CITIZEN_REOPEN_DISPUTE',
        entityType: 'Complaint',
        entityId: complaint._id,
        details: { comment },
        ipAddress: req.ip,
      });
    }

    return res.status(201).json({ success: true, feedback: fb, complaint });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createComplaint,
  listComplaints,
  getComplaintById,
  updateComplaintStatus,
  uploadComplaintImage,
  getComplaintHistory,
  submitFeedback,
};
