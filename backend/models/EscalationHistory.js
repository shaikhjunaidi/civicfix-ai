const mongoose = require('mongoose');

const escalationHistorySchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    ruleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EscalationRule',
      default: null,
    },
    escalationLevel: { type: Number, default: 1 },
    reason: { type: String, required: true },
    escalatedToUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notifiedEmail: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EscalationHistory', escalationHistorySchema);
