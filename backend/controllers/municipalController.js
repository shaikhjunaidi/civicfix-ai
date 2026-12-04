const {
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  Assignment,
  EscalationHistory,
  User,
} = require('../models');
const { createNotification, logAudit } = require('../utils/audit');
const { isValidObjectId, sanitizeText } = require('../utils/validate');

async function getMunicipalDashboard(req, res, next) {
  try {
    const deptId = req.user.departmentId?._id || req.user.departmentId;
    if (!deptId) {
      return res.status(400).json({ success: false, message: 'Municipal user is not linked to a department.' });
    }

    const [complaints, workers] = await Promise.all([
      Complaint.find({ assignedDepartmentId: deptId })
        .populate('categoryId', 'name slug')
        .populate('assignedWorkerId', 'fullName email phone isAvailableWorker')
        .sort({ createdAt: -1 })
        .lean(),
      User.find({ role: 'FIELD_WORKER', departmentId: deptId, isActive: true })
        .select('fullName email phone isAvailableWorker')
        .lean(),
    ]);

    const ids = complaints.map((c) => c._id);
    const images = await ComplaintImage.find({ complaintId: { $in: ids } }).lean();
    const imgMap = {};
    for (const img of images) {
      const k = String(img.complaintId);
      if (!imgMap[k]) imgMap[k] = [];
      imgMap[k].push(img);
    }

    const stats = {
      departmentAssignments: complaints.length,
      activeWork: complaints.filter((c) => ['APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'RETURNED_FOR_REWORK'].includes(c.status)).length,
      availableWorkers: workers.filter((w) => w.isAvailableWorker).length,
      overdueTasks: complaints.filter((c) => c.isOverdue && !['RESOLVED', 'REJECTED', 'MERGED'].includes(c.status)).length,
      resolvedCount: complaints.filter((c) => c.status === 'RESOLVED').length,
      awaitingVerification: complaints.filter((c) => c.status === 'AWAITING_VERIFICATION').length,
    };

    const areaMap = {};
    for (const c of complaints) {
      areaMap[c.publicAreaLabel] = (areaMap[c.publicAreaLabel] || 0) + 1;
    }

    return res.json({
      success: true,
      department: req.user.departmentId,
      stats,
      workers,
      areaDistribution: Object.entries(areaMap).map(([area, count]) => ({ area, count })),
      complaints: complaints.map((c) => ({ ...c, images: imgMap[String(c._id)] || [] })),
    });
  } catch (err) {
    return next(err);
  }
}

async function assignDepartmentWorker(req, res, next) {
  try {
    const deptId = req.user.departmentId?._id || req.user.departmentId;
    const { id } = req.params;
    const { workerId, resolutionDeadline, notes } = req.body;

    if (!isValidObjectId(id) || !isValidObjectId(workerId)) {
      return res.status(400).json({ success: false, message: 'Valid complaint ID and worker ID required.' });
    }

    const complaint = await Complaint.findOne({ _id: id, assignedDepartmentId: deptId });
    if (!complaint) {
      return res.status(404).json({ success: false, message: 'Complaint not found in your department.' });
    }

    const worker = await User.findOne({ _id: workerId, role: 'FIELD_WORKER', departmentId: deptId, isActive: true });
    if (!worker) {
      return res.status(404).json({ success: false, message: 'Field worker not found in your department.' });
    }

    const prevStatus = complaint.status;
    complaint.assignedWorkerId = worker._id;
    complaint.status = 'ASSIGNED';
    if (resolutionDeadline) complaint.resolutionDeadline = new Date(resolutionDeadline);
    await complaint.save();

    await Assignment.updateMany({ complaintId: complaint._id, isActive: true }, { isActive: false });
    await Assignment.create({
      complaintId: complaint._id,
      departmentId: deptId,
      workerId: worker._id,
      assignedBy: req.user._id,
      notes: sanitizeText(notes || '', 400),
      dueAt: complaint.resolutionDeadline,
      isActive: true,
    });

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'ASSIGNED',
      comment: sanitizeText(notes || `Dispatched to field worker ${worker.fullName}.`, 400),
      isPublic: true,
    });

    await createNotification({
      userId: worker._id,
      complaintId: complaint._id,
      title: `Work Assigned: ${complaint.complaintCode}`,
      message: `Assigned "${complaint.title}" in ${complaint.publicAreaLabel}.`,
      type: 'ASSIGNMENT',
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

async function escalateDepartmentComplaint(req, res, next) {
  try {
    const deptId = req.user.departmentId?._id || req.user.departmentId;
    const { id } = req.params;
    const reason = sanitizeText(req.body.reason || 'Unresolved department task escalated for admin intervention.', 400);

    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });
    const complaint = await Complaint.findOne({ _id: id, assignedDepartmentId: deptId });
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found in your department.' });

    const prevStatus = complaint.status;
    complaint.status = 'ESCALATED';
    complaint.isOverdue = true;
    complaint.escalationLevel = (complaint.escalationLevel || 0) + 1;
    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'ESCALATED',
      comment: `Escalated by municipal authority: ${reason}`,
      isPublic: true,
    });

    const admins = await User.find({ role: 'ADMIN', isActive: true }).lean();
    for (const admin of admins) {
      await EscalationHistory.create({
        complaintId: complaint._id,
        escalationLevel: complaint.escalationLevel,
        reason,
        escalatedToUserId: admin._id,
        notifiedEmail: admin.email,
      });
      await createNotification({
        userId: admin._id,
        complaintId: complaint._id,
        title: `Municipal Escalation: ${complaint.complaintCode}`,
        message: reason,
        type: 'ESCALATION',
      });
    }

    await logAudit({
      actorId: req.user._id,
      action: 'MUNICIPAL_ESCALATE_COMPLAINT',
      entityType: 'Complaint',
      entityId: complaint._id,
      details: { reason },
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getMunicipalDashboard, assignDepartmentWorker, escalateDepartmentComplaint };
