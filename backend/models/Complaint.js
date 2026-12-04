const mongoose = require('mongoose');

const STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'ASSIGNED',
  'IN_PROGRESS',
  'AWAITING_VERIFICATION',
  'RESOLVED',
  'REJECTED',
  'RETURNED_FOR_REWORK',
  'MERGED',
  'ESCALATED',
];

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const complaintSchema = new mongoose.Schema(
  {
    complaintCode: { type: String, required: true, unique: true, index: true },
    citizenId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    latitude: { type: Number, required: true, min: -90, max: 90 },
    longitude: { type: Number, required: true, min: -180, max: 180 },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    address: { type: String, required: true, trim: true, maxlength: 255 },
    publicAreaLabel: { type: String, required: true, trim: true, maxlength: 140 },
    reportedSeverity: { type: String, enum: PRIORITIES, default: 'MEDIUM' },
    aiPredictedCategory: { type: String, default: null },
    aiConfidence: { type: Number, default: null },
    aiSummary: { type: String, default: null },
    priority: { type: String, enum: PRIORITIES, default: 'MEDIUM', index: true },
    priorityOverridden: { type: Boolean, default: false },
    status: { type: String, enum: STATUSES, default: 'SUBMITTED', index: true },
    assignedDepartmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    assignedWorkerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    mergedIntoId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null,
    },
    rejectionReason: { type: String, default: null },
    resolutionDeadline: { type: Date, default: null, index: true },
    isOverdue: { type: Boolean, default: false, index: true },
    escalationLevel: { type: Number, default: 0 },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ createdAt: -1 });

const Complaint = mongoose.model('Complaint', complaintSchema);
Complaint.STATUSES = STATUSES;
Complaint.PRIORITIES = PRIORITIES;
module.exports = Complaint;
