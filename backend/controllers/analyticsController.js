const { Complaint, Category, Department } = require('../models');
const { predictiveAnalytics } = require('../services/aiClient');

async function getPublicOverview(_req, res, next) {
  try {
    const [total, resolved, inProgress, categories, publicComplaints] = await Promise.all([
      Complaint.countDocuments({ status: { $nin: ['REJECTED', 'MERGED'] } }),
      Complaint.countDocuments({ status: 'RESOLVED' }),
      Complaint.countDocuments({ status: { $in: ['APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION'] } }),
      Category.find({ isActive: true }).populate('defaultDepartmentId', 'name code').sort({ name: 1 }).lean(),
      Complaint.find({ status: { $nin: ['REJECTED', 'MERGED'] } })
        .select('complaintCode title categoryId status priority latitude longitude publicAreaLabel createdAt resolvedAt')
        .populate('categoryId', 'name slug iconName')
        .sort({ createdAt: -1 })
        .limit(80)
        .lean(),
    ]);

    const resTimes = publicComplaints
      .filter((c) => c.resolvedAt && c.createdAt)
      .map((c) => (new Date(c.resolvedAt) - new Date(c.createdAt)) / 3600000);
    const avgResolutionHours = resTimes.length
      ? Number((resTimes.reduce((a, b) => a + b, 0) / resTimes.length).toFixed(1))
      : null;

    const categoryCounts = {};
    for (const c of publicComplaints) {
      const name = c.categoryId?.name || 'Other';
      categoryCounts[name] = (categoryCounts[name] || 0) + 1;
    }

    return res.json({
      success: true,
      stats: {
        totalComplaints: total,
        resolvedComplaints: resolved,
        inProgressComplaints: inProgress,
        avgResolutionHours,
        resolutionRatePercent: total > 0 ? Math.round((resolved / total) * 100) : 0,
      },
      categories: categories.map((cat) => ({
        ...cat,
        count: categoryCounts[cat.name] || 0,
      })),
      mapPoints: publicComplaints.map((c) => ({
        id: String(c._id),
        complaintCode: c.complaintCode,
        title: c.title,
        category: c.categoryId?.name || 'Other',
        status: c.status,
        priority: c.priority,
        latitude: c.latitude,
        longitude: c.longitude,
        publicAreaLabel: c.publicAreaLabel,
        createdAt: c.createdAt,
      })),
    });
  } catch (err) {
    return next(err);
  }
}

async function getAnalyticsOverview(_req, res, next) {
  try {
    const complaints = await Complaint.find()
      .populate('categoryId', 'name')
      .populate('assignedDepartmentId', 'name')
      .lean();

    const payload = complaints.map((c) => ({
      id: String(c._id),
      category: c.categoryId?.name || 'Other Infrastructure Damage',
      department: c.assignedDepartmentId?.name || null,
      status: c.status,
      priority: c.priority,
      latitude: c.latitude,
      longitude: c.longitude,
      public_area_label: c.publicAreaLabel,
      created_at: new Date(c.createdAt).toISOString(),
      resolved_at: c.resolvedAt ? new Date(c.resolvedAt).toISOString() : null,
    }));

    const mlInsights = await predictiveAnalytics(payload);
    return res.json({ success: true, ...mlInsights });
  } catch (err) {
    return next(err);
  }
}

async function getCategoryAnalytics(_req, res, next) {
  try {
    const [categories, complaints] = await Promise.all([
      Category.find().lean(),
      Complaint.find().select('categoryId status').lean(),
    ]);
    const counts = {};
    for (const cat of categories) {
      counts[String(cat._id)] = { name: cat.name, total: 0, resolved: 0, open: 0 };
    }
    for (const c of complaints) {
      const entry = counts[String(c.categoryId)];
      if (!entry) continue;
      entry.total += 1;
      if (c.status === 'RESOLVED') entry.resolved += 1;
      else if (!['REJECTED', 'MERGED'].includes(c.status)) entry.open += 1;
    }
    return res.json({ success: true, categories: Object.values(counts) });
  } catch (err) {
    return next(err);
  }
}

async function getAreaAnalytics(_req, res, next) {
  try {
    const complaints = await Complaint.find({ status: { $nin: ['REJECTED', 'MERGED'] } })
      .populate('categoryId', 'name')
      .lean();
    const areas = {};
    for (const c of complaints) {
      const label = c.publicAreaLabel || 'Community Zone';
      if (!areas[label]) {
        areas[label] = { area: label, total: 0, resolved: 0, overdue: 0, centerLat: c.latitude, centerLng: c.longitude };
      }
      areas[label].total += 1;
      if (c.status === 'RESOLVED') areas[label].resolved += 1;
      if (c.isOverdue) areas[label].overdue += 1;
    }
    return res.json({
      success: true,
      areas: Object.values(areas).sort((a, b) => b.total - a.total),
    });
  } catch (err) {
    return next(err);
  }
}

async function getDepartmentAnalytics(_req, res, next) {
  try {
    const [departments, complaints] = await Promise.all([
      Department.find().lean(),
      Complaint.find().select('assignedDepartmentId status isOverdue createdAt resolvedAt').lean(),
    ]);
    const perf = {};
    for (const d of departments) {
      perf[String(d._id)] = {
        id: String(d._id),
        name: d.name,
        code: d.code,
        total: 0,
        resolved: 0,
        unresolved: 0,
        overdue: 0,
      };
    }
    for (const c of complaints) {
      const entry = c.assignedDepartmentId && perf[String(c.assignedDepartmentId)];
      if (!entry) continue;
      entry.total += 1;
      if (c.status === 'RESOLVED') entry.resolved += 1;
      else if (!['REJECTED', 'MERGED'].includes(c.status)) entry.unresolved += 1;
      if (c.isOverdue && c.status !== 'RESOLVED') entry.overdue += 1;
    }
    return res.json({ success: true, departments: Object.values(perf) });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getPublicOverview,
  getAnalyticsOverview,
  getCategoryAnalytics,
  getAreaAnalytics,
  getDepartmentAnalytics,
};
