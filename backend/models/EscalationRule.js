const mongoose = require('mongoose');

const escalationRuleSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    triggerStatus: {
      type: String,
      enum: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ASSIGNED', 'IN_PROGRESS', 'AWAITING_VERIFICATION'],
      required: true,
    },
    thresholdHours: { type: Number, required: true, min: 1 },
    escalationLevel: { type: Number, default: 1, min: 1 },
    targetRole: {
      type: String,
      enum: ['ADMIN', 'MUNICIPAL_AUTHORITY'],
      default: 'ADMIN',
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('EscalationRule', escalationRuleSchema);
