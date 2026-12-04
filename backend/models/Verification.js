const mongoose = require('mongoose');

const verificationSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    officerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    decision: {
      type: String,
      enum: ['APPROVED', 'REJECTED', 'RETURNED_FOR_REWORK'],
      required: true,
    },
    remarks: { type: String, default: '' },
    aiRecommendation: {
      type: String,
      enum: ['LIKELY_RESOLVED', 'POSSIBLY_RESOLVED', 'FURTHER_INSPECTION_REQUIRED', null],
      default: null,
    },
    aiSimilarityScore: { type: Number, default: null },
    aiDiffSummary: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Verification', verificationSchema);
