const cron = require('node-cron');
const { Complaint, EscalationRule, EscalationHistory, User, ComplaintUpdate } = require('../models');
const { createNotification } = require('../utils/audit');

async function evaluateEscalations() {
  const rules = await EscalationRule.find({ isActive: true }).lean();
  if (!rules.length) return { escalatedCount: 0 };

  const now = Date.now();
  let escalatedCount = 0;

  const admins = await User.find({ role: 'ADMIN', isActive: true }).lean();
  const municipalUsers = await User.find({ role: 'MUNICIPAL_AUTHORITY', isActive: true }).lean();

  for (const rule of rules) {
    const cutoff = new Date(now - rule.thresholdHours * 3600 * 1000);

    const overdueComplaints = await Complaint.find({
      status: rule.triggerStatus,
      updatedAt: { $lte: cutoff },
      escalationLevel: { $lt: rule.escalationLevel },
    });

    for (const complaint of overdueComplaints) {
      complaint.isOverdue = true;
      complaint.escalationLevel = rule.escalationLevel;
      if (complaint.status === 'SUBMITTED' || complaint.status === 'ASSIGNED') {
        const prev = complaint.status;
        complaint.status = 'ESCALATED';
        await ComplaintUpdate.create({
          complaintId: complaint._id,
          updatedBy: admins[0]?._id || complaint.citizenId,
          previousStatus: prev,
          newStatus: 'ESCALATED',
          comment: `Auto-escalated by rule "${rule.name}" after ${rule.thresholdHours}h threshold.`,
          isPublic: true,
        });
      }
      await complaint.save();

      let targetUsers = admins;
      if (rule.targetRole === 'MUNICIPAL_AUTHORITY' && complaint.assignedDepartmentId) {
        const deptHeads = municipalUsers.filter(
          (u) => u.departmentId && String(u.departmentId) === String(complaint.assignedDepartmentId)
        );
        if (deptHeads.length) targetUsers = deptHeads;
      }

      for (const recipient of targetUsers) {
        await EscalationHistory.create({
          complaintId: complaint._id,
          ruleId: rule._id,
          escalationLevel: rule.escalationLevel,
          reason: `${rule.name}: threshold ${rule.thresholdHours}h exceeded while in ${rule.triggerStatus}.`,
          escalatedToUserId: recipient._id,
          notifiedEmail: recipient.email,
        });

        await createNotification({
          userId: recipient._id,
          complaintId: complaint._id,
          title: `Escalation L${rule.escalationLevel}: ${complaint.complaintCode}`,
          message: `Complaint "${complaint.title}" exceeded ${rule.thresholdHours}h in ${rule.triggerStatus} and has been flagged overdue.`,
          type: 'ESCALATION',
        });
      }

      escalatedCount += 1;
    }
  }

  return { escalatedCount };
}

let scheduledTask = null;

function startEscalationScheduler() {
  const intervalMin = Math.max(1, Number(process.env.ESCALATION_CHECK_INTERVAL_MIN || 5));
  const cronExpr = `*/${Math.min(59, intervalMin)} * * * *`;
  if (scheduledTask) scheduledTask.stop();
  scheduledTask = cron.schedule(cronExpr, () => {
    evaluateEscalations().catch((err) => console.error('[EscalationScheduler]', err.message));
  });
  return scheduledTask;
}

module.exports = { evaluateEscalations, startEscalationScheduler };
