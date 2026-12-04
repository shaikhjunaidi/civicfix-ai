const mongoose = require('mongoose');

const aiAnalysisResultSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    analysisType: {
      type: String,
      enum: [
        'IMAGE_CLASSIFICATION',
        'DESCRIPTION_NLP',
        'DUPLICATE_CHECK',
        'PRIORITY_SCORE',
        'REPAIR_VERIFICATION',
      ],
      required: true,
    },
    modelName: { type: String, required: true },
    isFallback: { type: Boolean, default: false },
    confidence: { type: Number, default: null },
    resultPayload: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true }
);

aiAnalysisResultSchema.index({ complaintId: 1, analysisType: 1 });

module.exports = mongoose.model('AiAnalysisResult', aiAnalysisResultSchema);
