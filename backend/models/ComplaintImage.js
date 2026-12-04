const mongoose = require('mongoose');

const complaintImageSchema = new mongoose.Schema(
  {
    complaintId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    imageType: {
      type: String,
      enum: ['ORIGINAL', 'PROGRESS', 'AFTER_REPAIR'],
      default: 'ORIGINAL',
      index: true,
    },
    filePath: { type: String, required: true },
    originalFilename: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSizeBytes: { type: Number, required: true },
    perceptualHash: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('ComplaintImage', complaintImageSchema);
