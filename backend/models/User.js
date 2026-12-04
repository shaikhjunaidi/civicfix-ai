const mongoose = require('mongoose');

const ROLES = [
  'CITIZEN',
  'ADMIN',
  'MUNICIPAL_AUTHORITY',
  'FIELD_WORKER',
  'VERIFICATION_OFFICER',
];

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, trim: true, default: '' },
    role: { type: String, enum: ROLES, default: 'CITIZEN', index: true },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    isActive: { type: Boolean, default: true },
    isAvailableWorker: { type: Boolean, default: true },
  },
  { timestamps: true }
);

userSchema.methods.toSafeJSON = function () {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    email: this.email,
    phone: this.phone,
    role: this.role,
    departmentId: this.departmentId,
    isActive: this.isActive,
    isAvailableWorker: this.isAvailableWorker,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);
User.ROLES = ROLES;
module.exports = User;
