const bcrypt = require('bcrypt');
const {
  Complaint,
  ComplaintImage,
  ComplaintUpdate,
  Assignment,
  Category,
  Department,
  DuplicateComplaint,
  EscalationRule,
  EscalationHistory,
  User,
} = require('../models');
const { evaluateEscalations } = require('../services/escalationJob');
const { createNotification, logAudit } = require('../utils/audit');
const { isValidObjectId, sanitizeText } = require('../utils/validate');

async function getAdminDashboard(req, res, next) {
  try {
    const [
      totalComplaints,
      newComplaints,
      pendingReview,
      unassignedComplaints,
      activeAssignments,
      overdueComplaints,
      resolvedComplaints,
      categories,
      departments,
      allComplaints,
    ] = await Promise.all([
      Complaint.countDocuments(),
      Complaint.countDocuments({ status: 'SUBMITTED' }),
      Complaint.countDocuments({ status: { $in: ['SUBMITTED', 'UNDER_REVIEW'] } }),
      Complaint.countDocuments({
        assignedWorkerId: null,
        status: { $nin: ['RESOLVED', 'REJECTED', 'MERGED'] },
      }),
      Complaint.countDocuments({ status: { $in: ['ASSIGNED', 'IN_PROGRESS', 'RETURNED_FOR_REWORK'] } }),
      Complaint.countDocuments({ isOverdue: true, status: { $nin: ['RESOLVED', 'REJECTED', 'MERGED'] } }),
      Complaint.countDocuments({ status: 'RESOLVED' }),
      Category.find().lean(),
      Department.find().lean(),
      Complaint.find().select('categoryId assignedDepartmentId status priority createdAt resolvedAt').lean(),
    ]);

    const catMap = Object.fromEntries(categories.map((c) => [String(c._id), c.name]));
    const categoryCounts = {};
    for (const c of categories) categoryCounts[c.name] = 0;

    const monthlyMap = {};
    const deptPerfMap = {};
    for (const d of departments) {
      deptPerfMap[String(d._id)] = {
        departmentId: String(d._id),
        name: d.name,
        code: d.code,
        total: 0,
        resolved: 0,
        active: 0,
        overdue: 0,
      };
    }

    for (const item of allComplaints) {
      const catName = catMap[String(item.categoryId)] || 'Other';
      categoryCounts[catName] = (categoryCounts[catName] || 0) + 1;

      const ym = new Date(item.createdAt).toISOString().slice(0, 7);
      monthlyMap[ym] = (monthlyMap[ym] || 0) + 1;

      if (item.assignedDepartmentId && deptPerfMap[String(item.assignedDepartmentId)]) {
        const dp = deptPerfMap[String(item.assignedDepartmentId)];
        dp.total += 1;
        if (item.status === 'RESOLVED') dp.resolved += 1;
        else if (!['REJECTED', 'MERGED'].includes(item.status)) dp.active += 1;
      }
    }

    const monthlyTrend = Object.entries(monthlyMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, count]) => ({ month, count }));

    return res.json({
      success: true,
      stats: {
        totalComplaints,
        newComplaints,
        pendingReview,
        unassignedComplaints,
        activeAssignments,
        overdueComplaints,
        resolvedComplaints,
      },
      categoryChart: Object.entries(categoryCounts).map(([name, count]) => ({ name, count })),
      monthlyChart: monthlyTrend,
      departmentPerformance: Object.values(deptPerfMap),
    });
  } catch (err) {
    return next(err);
  }
}

async function getAdminComplaints(req, res, next) {
  try {
    const { status, priority, overdue, search } = req.query;
    const filter = {};
    if (status) filter.status = String(status).toUpperCase();
    if (priority) filter.priority = String(priority).toUpperCase();
    if (overdue === 'true') filter.isOverdue = true;
    if (search) {
      const q = sanitizeText(String(search), 80);
      filter.$or = [
        { complaintCode: { $regex: q, $options: 'i' } },
        { title: { $regex: q, $options: 'i' } },
        { publicAreaLabel: { $regex: q, $options: 'i' } },
      ];
    }

    const complaints = await Complaint.find(filter)
      .populate('categoryId', 'name slug')
      .populate('assignedDepartmentId', 'name code')
      .populate('assignedWorkerId', 'fullName email')
      .populate('citizenId', 'fullName email')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const ids = complaints.map((c) => c._id);
    const [images, duplicates] = await Promise.all([
      ComplaintImage.find({ complaintId: { $in: ids } }).lean(),
      DuplicateComplaint.find({ sourceComplaintId: { $in: ids }, status: 'DETECTED' })
        .populate('targetComplaintId', 'complaintCode title status publicAreaLabel')
        .lean(),
    ]);

    const imgMap = {};
    for (const img of images) {
      const k = String(img.complaintId);
      if (!imgMap[k]) imgMap[k] = [];
      imgMap[k].push(img);
    }

    const dupMap = {};
    for (const d of duplicates) {
      const k = String(d.sourceComplaintId);
      if (!dupMap[k]) dupMap[k] = [];
      dupMap[k].push(d);
    }

    const enriched = complaints.map((c) => ({
      ...c,
      images: imgMap[String(c._id)] || [],
      potentialDuplicates: dupMap[String(c._id)] || [],
    }));

    return res.json({ success: true, complaints: enriched });
  } catch (err) {
    return next(err);
  }
}

async function approveComplaint(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });

    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const prevStatus = complaint.status;
    complaint.status = 'APPROVED';
    if (req.body.priority && Complaint.PRIORITIES.includes(String(req.body.priority).toUpperCase())) {
      complaint.priority = String(req.body.priority).toUpperCase();
      complaint.priorityOverridden = true;
    }
    if (req.body.departmentId && isValidObjectId(req.body.departmentId)) {
      complaint.assignedDepartmentId = req.body.departmentId;
    }
    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'APPROVED',
      comment: sanitizeText(req.body.comment || 'Complaint approved by administrator for dispatch.', 400),
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Complaint Approved: ${complaint.complaintCode}`,
      message: `Your complaint "${complaint.title}" has been approved for municipal action.`,
      type: 'STATUS',
    });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_APPROVE_COMPLAINT',
      entityType: 'Complaint',
      entityId: complaint._id,
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

async function assignComplaint(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });

    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const { departmentId, workerId, priority, resolutionDeadline, notes } = req.body;
    if (!departmentId || !isValidObjectId(departmentId)) {
      return res.status(400).json({ success: false, message: 'Valid departmentId is required.' });
    }

    const dept = await Department.findById(departmentId);
    if (!dept) return res.status(404).json({ success: false, message: 'Department not found.' });

    const prevStatus = complaint.status;
    complaint.assignedDepartmentId = dept._id;
    if (priority && Complaint.PRIORITIES.includes(String(priority).toUpperCase())) {
      complaint.priority = String(priority).toUpperCase();
      complaint.priorityOverridden = true;
    }
    if (resolutionDeadline) {
      complaint.resolutionDeadline = new Date(resolutionDeadline);
    }

    if (workerId && isValidObjectId(workerId)) {
      const worker = await User.findOne({ _id: workerId, role: 'FIELD_WORKER', isActive: true });
      if (!worker) return res.status(400).json({ success: false, message: 'Invalid field worker.' });
      complaint.assignedWorkerId = worker._id;
      complaint.status = 'ASSIGNED';

      await Assignment.updateMany({ complaintId: complaint._id, isActive: true }, { isActive: false });
      await Assignment.create({
        complaintId: complaint._id,
        departmentId: dept._id,
        workerId: worker._id,
        assignedBy: req.user._id,
        notes: sanitizeText(notes || '', 400),
        dueAt: complaint.resolutionDeadline,
        isActive: true,
      });

      await createNotification({
        userId: worker._id,
        complaintId: complaint._id,
        title: `New Task Assigned: ${complaint.complaintCode}`,
        message: `You have been assigned "${complaint.title}" (${complaint.priority}).`,
        type: 'ASSIGNMENT',
      });
    } else {
      complaint.status = 'APPROVED';
      const deptLeads = await User.find({
        role: 'MUNICIPAL_AUTHORITY',
        departmentId: dept._id,
        isActive: true,
      }).select('_id');
      for (const lead of deptLeads) {
        await createNotification({
          userId: lead._id,
          complaintId: complaint._id,
          title: `Department Dispatch: ${complaint.complaintCode}`,
          message: `Complaint "${complaint.title}" assigned to ${dept.name}.`,
          type: 'ASSIGNMENT',
        });
      }
    }

    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: complaint.status,
      comment: sanitizeText(
        notes || `Assigned to ${dept.name}${complaint.assignedWorkerId ? ' and dispatched to field worker' : ''}.`,
        400
      ),
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Department Assigned: ${complaint.complaintCode}`,
      message: `Your complaint has been routed to ${dept.name}.`,
      type: 'ASSIGNMENT',
    });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_ASSIGN_COMPLAINT',
      entityType: 'Complaint',
      entityId: complaint._id,
      details: { departmentId: dept._id, workerId: complaint.assignedWorkerId, priority: complaint.priority },
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

async function rejectComplaint(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid ID.' });

    const reason = sanitizeText(req.body.reason || '', 500);
    if (!reason || reason.length < 5) {
      return res.status(400).json({ success: false, message: 'A rejection reason (min 5 chars) is required.' });
    }

    const complaint = await Complaint.findById(id);
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    const prevStatus = complaint.status;
    complaint.status = 'REJECTED';
    complaint.rejectionReason = reason;
    complaint.isOverdue = false;
    await complaint.save();

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'REJECTED',
      comment: `Rejected by admin: ${reason}`,
      isPublic: true,
    });

    await createNotification({
      userId: complaint.citizenId,
      complaintId: complaint._id,
      title: `Complaint Rejected: ${complaint.complaintCode}`,
      message: `Reason: ${reason}`,
      type: 'STATUS',
    });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_REJECT_COMPLAINT',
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

async function mergeDuplicateComplaint(req, res, next) {
  try {
    const { id } = req.params;
    const { targetComplaintId, notes } = req.body;
    if (!isValidObjectId(id) || !isValidObjectId(targetComplaintId) || id === targetComplaintId) {
      return res.status(400).json({ success: false, message: 'Valid distinct source and target complaint IDs are required.' });
    }

    const [source, target] = await Promise.all([
      Complaint.findById(id),
      Complaint.findById(targetComplaintId),
    ]);
    if (!source || !target) {
      return res.status(404).json({ success: false, message: 'Complaint not found.' });
    }

    const prevStatus = source.status;
    source.status = 'MERGED';
    source.mergedIntoId = target._id;
    source.isOverdue = false;
    await source.save();

    await DuplicateComplaint.updateOne(
      { sourceComplaintId: source._id, targetComplaintId: target._id },
      {
        $set: {
          status: 'CONFIRMED_MERGED',
          reviewedBy: req.user._id,
          reviewedAt: new Date(),
        },
        $setOnInsert: {
          geoDistanceMeters: 0,
          textSimilarity: 1,
          overallScore: 1,
        },
      },
      { upsert: true }
    );

    await ComplaintUpdate.create({
      complaintId: source._id,
      updatedBy: req.user._id,
      previousStatus: prevStatus,
      newStatus: 'MERGED',
      comment: sanitizeText(notes || `Merged into primary complaint ${target.complaintCode}. History retained.`, 400),
      isPublic: true,
    });

    await ComplaintUpdate.create({
      complaintId: target._id,
      updatedBy: req.user._id,
      previousStatus: target.status,
      newStatus: target.status,
      comment: `Duplicate report ${source.complaintCode} merged into this record.`,
      isPublic: true,
    });

    await createNotification({
      userId: source.citizenId,
      complaintId: source._id,
      title: `Report Merged: ${source.complaintCode}`,
      message: `Your report was linked with active ticket ${target.complaintCode} so all updates track together.`,
      type: 'STATUS',
    });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_MERGE_DUPLICATE',
      entityType: 'Complaint',
      entityId: source._id,
      details: { mergedInto: target._id },
      ipAddress: req.ip,
    });

    return res.json({ success: true, source, target });
  } catch (err) {
    return next(err);
  }
}

async function overridePriority(req, res, next) {
  try {
    const { id } = req.params;
    const priority = String(req.body.priority || '').toUpperCase();
    if (!isValidObjectId(id) || !Complaint.PRIORITIES.includes(priority)) {
      return res.status(400).json({ success: false, message: 'Valid complaint ID and priority required.' });
    }
    const complaint = await Complaint.findByIdAndUpdate(
      id,
      { priority, priorityOverridden: true },
      { new: true }
    );
    if (!complaint) return res.status(404).json({ success: false, message: 'Complaint not found.' });

    await ComplaintUpdate.create({
      complaintId: complaint._id,
      updatedBy: req.user._id,
      previousStatus: complaint.status,
      newStatus: complaint.status,
      comment: `Priority overridden to ${priority} by administrator.`,
      isPublic: true,
    });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_OVERRIDE_PRIORITY',
      entityType: 'Complaint',
      entityId: complaint._id,
      details: { priority },
      ipAddress: req.ip,
    });

    return res.json({ success: true, complaint });
  } catch (err) {
    return next(err);
  }
}

// Escalation rules & history
async function listEscalations(req, res, next) {
  try {
    const [rules, history] = await Promise.all([
      EscalationRule.find().sort({ escalationLevel: 1, thresholdHours: 1 }).lean(),
      EscalationHistory.find()
        .populate('complaintId', 'complaintCode title status priority')
        .populate('escalatedToUserId', 'fullName email role')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);
    return res.json({ success: true, rules, history });
  } catch (err) {
    return next(err);
  }
}

async function upsertEscalationRule(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 140);
    const triggerStatus = String(req.body.triggerStatus || '').toUpperCase();
    const thresholdHours = Number(req.body.thresholdHours);
    const escalationLevel = Number(req.body.escalationLevel || 1);
    const targetRole = ['ADMIN', 'MUNICIPAL_AUTHORITY'].includes(req.body.targetRole)
      ? req.body.targetRole
      : 'ADMIN';
    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;

    if (!name || !thresholdHours || thresholdHours < 1) {
      return res.status(400).json({ success: false, message: 'Valid rule name and thresholdHours (>=1) required.' });
    }

    let rule;
    if (req.params.id && isValidObjectId(req.params.id)) {
      rule = await EscalationRule.findByIdAndUpdate(
        req.params.id,
        { name, triggerStatus, thresholdHours, escalationLevel, targetRole, isActive },
        { new: true }
      );
    } else {
      rule = await EscalationRule.create({
        name,
        triggerStatus,
        thresholdHours,
        escalationLevel,
        targetRole,
        isActive,
      });
    }

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_UPSERT_ESCALATION_RULE',
      entityType: 'EscalationRule',
      entityId: rule._id,
      ipAddress: req.ip,
    });

    return res.json({ success: true, rule });
  } catch (err) {
    return next(err);
  }
}

async function triggerEscalationCheck(req, res, next) {
  try {
    const result = await evaluateEscalations();
    return res.json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

// User & Role Management
async function listUsers(req, res, next) {
  try {
    const users = await User.find()
      .select('-passwordHash')
      .populate('departmentId', 'name code')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, users });
  } catch (err) {
    return next(err);
  }
}

async function createStaffUser(req, res, next) {
  try {
    const fullName = sanitizeText(req.body.fullName, 120);
    const email = sanitizeText(req.body.email, 160).toLowerCase();
    const password = String(req.body.password || '');
    const role = String(req.body.role || '').toUpperCase();
    const phone = sanitizeText(req.body.phone || '', 30);
    const departmentId = req.body.departmentId && isValidObjectId(req.body.departmentId) ? req.body.departmentId : null;

    if (!fullName || !email || password.length < 8 || !User.ROLES.includes(role)) {
      return res.status(400).json({ success: false, message: 'Valid name, email, password (8+ chars), and role are required.' });
    }
    const existing = await User.findOne({ email });
    if (existing) return res.status(409).json({ success: false, message: 'Email already exists.' });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ fullName, email, passwordHash, role, phone, departmentId });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_CREATE_USER',
      entityType: 'User',
      entityId: user._id,
      details: { role, departmentId },
      ipAddress: req.ip,
    });

    return res.status(201).json({ success: true, user: user.toSafeJSON() });
  } catch (err) {
    return next(err);
  }
}

async function updateUserAccount(req, res, next) {
  try {
    const { id } = req.params;
    if (!isValidObjectId(id)) return res.status(400).json({ success: false, message: 'Invalid user ID.' });

    const updates = {};
    if (req.body.role && User.ROLES.includes(String(req.body.role).toUpperCase())) {
      updates.role = String(req.body.role).toUpperCase();
    }
    if (req.body.isActive !== undefined) updates.isActive = Boolean(req.body.isActive);
    if (req.body.isAvailableWorker !== undefined) updates.isAvailableWorker = Boolean(req.body.isAvailableWorker);
    if (req.body.departmentId !== undefined) {
      updates.departmentId = req.body.departmentId && isValidObjectId(req.body.departmentId) ? req.body.departmentId : null;
    }

    const user = await User.findByIdAndUpdate(id, updates, { new: true }).select('-passwordHash').populate('departmentId', 'name code');
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_UPDATE_USER',
      entityType: 'User',
      entityId: user._id,
      details: updates,
      ipAddress: req.ip,
    });

    return res.json({ success: true, user });
  } catch (err) {
    return next(err);
  }
}

// Category & Department Management
async function listMeta(req, res, next) {
  try {
    const [categories, departments] = await Promise.all([
      Category.find().populate('defaultDepartmentId', 'name code').sort({ name: 1 }).lean(),
      Department.find().sort({ name: 1 }).lean(),
    ]);
    return res.json({ success: true, categories, departments });
  } catch (err) {
    return next(err);
  }
}

async function upsertCategory(req, res, next) {
  try {
    const name = sanitizeText(req.body.name, 100);
    const description = sanitizeText(req.body.description || '', 255);
    const defaultPriority = Complaint.PRIORITIES.includes(String(req.body.defaultPriority || '').toUpperCase())
      ? String(req.body.defaultPriority).toUpperCase()
      : 'MEDIUM';
    const slaHours = Math.max(1, Number(req.body.slaHours || 72));
    const defaultDepartmentId =
      req.body.defaultDepartmentId && isValidObjectId(req.body.defaultDepartmentId)
        ? req.body.defaultDepartmentId
        : null;
    const isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : true;

    if (!name) return res.status(400).json({ success: false, message: 'Category name is required.' });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

    let category;
    if (req.params.id && isValidObjectId(req.params.id)) {
      category = await Category.findByIdAndUpdate(
        req.params.id,
        { name, slug, description, defaultPriority, slaHours, defaultDepartmentId, isActive },
        { new: true }
      );
    } else {
      category = await Category.create({
        name,
        slug,
        description,
        defaultPriority,
        slaHours,
        defaultDepartmentId,
        isActive,
      });
    }

    await logAudit({
      actorId: req.user._id,
      action: 'ADMIN_UPSERT_CATEGORY',
      entityType: 'Category',
      entityId: category._id,
      ipAddress: req.ip,
    });

    return res.json({ success: true, category });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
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
};
