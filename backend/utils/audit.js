const { AuditLog, Notification } = require('../models');

async function logAudit({ actorId = null, action, entityType, entityId = null, details = null, ipAddress = null }) {
  try {
    await AuditLog.create({
      actorId,
      action,
      entityType,
      entityId: entityId ? String(entityId) : null,
      details,
      ipAddress,
    });
  } catch (err) {
    console.error('[AuditLog Error]', err.message);
  }
}

async function createNotification({ userId, complaintId = null, title, message, type = 'SYSTEM' }) {
  try {
    return await Notification.create({
      userId,
      complaintId,
      title,
      message,
      type,
    });
  } catch (err) {
    console.error('[Notification Error]', err.message);
    return null;
  }
}

module.exports = { logAudit, createNotification };
