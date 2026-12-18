import mongoose from 'mongoose';
import { normalizeCollegeKey } from '../utils/college.js';

const adminRequestSchema = new mongoose.Schema(
  {
    applicantName: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, maxlength: 160 },
    passwordHash: { type: String, required: true, select: false },
    adminEmployeeId: { type: String, required: true, trim: true, maxlength: 40 },
    collegeName: { type: String, required: true, trim: true, maxlength: 150 },
    collegeKey: { type: String, required: true, trim: true, maxlength: 160, index: true },
    department: { type: String, trim: true, maxlength: 80, default: 'Administration' },
    designation: { type: String, trim: true, maxlength: 100, default: 'Election Officer' },
    phone: { type: String, trim: true, maxlength: 25, default: '' },
    reason: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    reviewNotes: { type: String, trim: true, maxlength: 500, default: '' },
    createdAdminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

adminRequestSchema.pre('validate', function (next) {
  if (this.collegeName) this.collegeKey = normalizeCollegeKey(this.collegeName);
  next();
});

adminRequestSchema.index({ collegeKey: 1, status: 1 });

export const AdminRequest = mongoose.model('AdminRequest', adminRequestSchema);
