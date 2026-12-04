const path = require('path');
const {
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  Verification,
  AiAnalysisResult,
} = require('../models');
const { verifyRepair } = require('../services/aiClient');
const { createNotification, logAudit } = require('../utils/audit');
const { isValidObjectId, sanitizeText } = require('../utils/validate');

async function getPendingVerifications(req, res, next) {
  try {
    const [pendingComplaints, history] = await Promise.all([
      Complaint.find({ status: 'AWAITING_VERIFICATION' })
        .populate('categoryId', 'name slug')
        .populate('assignedDepartmentId', 'name code')
        .populate('assignedWorkerId', 'fullName email')
        .sort({ updatedAt: -1 })
        .lean(),
      Verification.find()
        .populate('complaintId', 'complaintCode title status publicAreaLabel')
        .populate('officerId', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);

    const ids = pendingComplaints.map((c) => c._id);
    const [images, aiResults, updates] = await Promise.all([
      ComplaintImage.find({ complaintId: { $in: ids } }).lean(),
      AiAnalysisResult.find({ complaintId: { $in: ids }, analysisType: 'REPAIR_VERIFICATION' })
        .sort({ createdAt: -1 })
        .lean(),
      ComplaintUpdate.find({ complaintId: { $in: ids } }).sort({ createdAt: -1 }).lean(),
    ]);

    const imgMap = {};
    for (const img of images) {
      const k = String(img.complaintId);
      if (!imgMap[k]) imgMap[k] = [];
      imgMap[k].push(img);
    }

    const aiMap = {};
    for (const a of aiResults) {
      const k = String(a.complaintId);
      if (!aiMap[k]) aiMap[k] = a.resultPayload;
    }

    const updMap = {};
    for (const u of updates) {
      const k = String(u.complaintId);
      if (!updMap[k]) updMap[k] = [];
      updMap[k].push(u);
    }

    const enriched = await Promise.all(
      pendingComplaints.map(async (c) => {
        const imgs = imgMap[String(c._id)] || [];
        let aiComparison = aiMap[String(c._id)] || null;

        // Generate on-demand AI comparison if before & after images exist but no cached result yet
        if (!aiComparison) {
          const beforeImg = imgs.find((i) => i.imageType === 'ORIGINAL');
          const afterImg = [...imgs].reverse().find((i) => i.imageType === 'AFTER_REPAIR');
          if (beforeImg && afterImg) {
            const latestRemark = (updMap[String(c._id)] || []).find((u) => u.newStatus === 'AWAITING_VERIFICATION')?.comment || '';
            aiComparison = await verifyRepair({
              before_image_path: path.resolve(__dirname, '..', beforeImg.filePath.replace(/^\//, '')),
              after_image_path: path.resolve(__dirname, '..', afterImg.filePath.replace(/^\//, '')),
              category: c.categoryId?.name || '',
              completion_remarks: latestRemark,
            });
          }
        }

        return {
          ...c,
          images: imgs,
          aiComparison,
          updates: updMap[String(c._id)] || [],
        };
      })
    );

    return res.json({ success: true, pending: enriched, history });
  } catch (err) {
    return next(err);
  }
}

async function approveVerification(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });

    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    if (complaint.status !== 'AWAITING_VERIFICATION') {
      return res.status(400).json({ success: false, message: 'Complaint is not awaiting verification.' });
    }

    const remarks = sanitizeText(req.body.remarks || 'Repair verified and approved.', 800);
    const aiResult = await AiAnalysisResult.findOne({
      complaintId: complaint._id,
      analysisType: 'REPAIR_VERIFICATION',
    }).sort({ createdAt: -1 });

    complaint.status = 'RESOLVED';
    complaint.resolvedAt = new Date();
    complaint.isOverdue = false;
    await complaint.save();

    const verification = await Verification.create({
      complaintId: complaint._id,
      officerId: req.user._id,
      decision: 'APPROVED',
      remarks,
      aiRecommendation: aiResult?.resultPayload?.recommendation || null,
      aiSimilarityScore: aiResult?.resultPayload?.similarity_score || null,
      aiDiffSummary: aiResult?.resultPayload?.metrics || null,
    });

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: 'AWAITING_VERIFICATION',
      newStatus: 'RESOLVED',
      comment: `Verification approved: ${remarks}`,
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Issue Resolved: ${complaint.complaintCode}`,
      message: `Your complaint "${complaint.title}" has been verified as resolved. You can now rate the repair.`,
      type: 'VERIFICATION',
    });

    await logAudit({
      actorId: req.user._id,
      action: 'VERIFICATION_APPROVE',
      entityType: 'Complaint',
      entityId: complaint._id,
      details: { remarks },
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint, verification });
  } catch (err) {
    return next(err);
  }
}

async function rejectVerification(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });

    const remarks = sanitizeText(req.body.remarks || '', 800);
    if (!remarks || remarks.length < 5) {
      return res.status(400).json({ success: false, message: 'Verification rejection remarks (min 5 chars) are required.' });
    }

    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });
    if (complaint.status !== 'AWAITING_VERIFICATION') {
      return res.status(400).json({ success: false, message: 'Complaint is not awaiting verification.' });
    }

    const decision = req.body.returnForRework === false ? 'REJECTED' : 'RETURNED_FOR_REWORK';
    const aiResult = await AiAnalysisResult.findOne({
      complaintId: complaint._id,
      analysisType: 'REPAIR_VERIFICATION',
    }).sort({ createdAt: -1 });

    complaint.status = decision;
    await complaint.save();

    const verification = await Verification.create({
      complaintId: complaint._id,
      officerId: req.user._id,
      decision,
      remarks,
      aiRecommendation: aiResult?.resultPayload?.recommendation || null,
      aiSimilarityScore: aiResult?.resultPayload?.similarity_score || null,
      aiDiffSummary: aiResult?.resultPayload?.metrics || null,
    });

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: 'AWAITING_VERIFICATION',
      newStatus: decision,
      comment: `Verification ${decision === 'RETURNED_FOR_REWORK' ? 'returned for rework' : 'rejected'}: ${remarks}`,
      isPublic: true,
    });

    if (complaint.assignedWorkerId) {
      await createNotification({
        userId: complaint.assignedWorkerId,
        complaintId: complaint._id,
        title: `Rework Required: ${complaint.complaintCode}`,
        message: `Verification remarks: ${remarks}`,
        type: 'VERIFICATION',
      });
    }

    await logAudit({
      actorId: req.user._id,
      action: 'VERIFICATION_REJECT',
      entityType: 'Complaint',
      entityId: complaint._id,
      details: { decision, remarks },
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint, verification });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getPendingVerifications, approveVerification, rejectVerification };
