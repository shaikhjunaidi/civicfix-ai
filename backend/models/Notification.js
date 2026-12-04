const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null,
    },
    title: { type: String, required: true, maxlength: 180 },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ['STATUS', 'ASSIGNMENT', 'ESCALATION', 'VERIFICATION', 'SYSTEM'],
      default: 'SYSTEM',
    },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
