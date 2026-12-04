const mongoose = require('mongoose');

const duplicateComplaintSchema = new mongoose.Schema(
  {
    sourceComplaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    targetComplaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    geoDistanceMeters: { type: Number, required: true },
    textSimilarity: { type: Number, required: true },
    imageSimilarity: { type: Number, default: null },
    overallScore: { type: Number, required: true },
    status: {
      type: String,
      enum: ['DETECTED', 'CONFIRMED_MERGED', 'DISMISSED'],
      default: 'DETECTED',
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

duplicateComplaintSchema.index({ sourceComplaintId: 1, targetComplaintId: 1 }, { unique: true });

module.exports = mongoose.model('DuplicateComplaint', duplicateComplaintSchema);
