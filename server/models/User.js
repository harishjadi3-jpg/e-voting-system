import mongoose from 'mongoose';
import { normalizeCollegeKey } from '../utils/college.js';

const imageSchema = new mongoose.Schema(
  { data: { type: Buffer, select: false }, contentType: String },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    collegeId: { type: String, required: true, trim: true, maxlength: 40 },
    collegeName: { type: String, required: true, trim: true, maxlength: 150, default: 'Default College' },
    collegeKey: { type: String, required: true, trim: true, maxlength: 160, index: true },
    department: { type: String, trim: true, maxlength: 80, default: '' },
    year: { type: String, trim: true, maxlength: 20, default: '' },
    section: { type: String, trim: true, maxlength: 30, default: '' },
    phone: { type: String, trim: true, maxlength: 25, default: '' },
    role: { type: String, enum: ['super_admin', 'admin', 'user'], default: 'user', index: true },
    profileImage: { type: imageSchema, default: undefined },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.hasPhoto = !!ret.profileImage?.contentType;
        delete ret.profileImage;
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('validate', function (next) {
  if (this.collegeName) this.collegeKey = normalizeCollegeKey(this.collegeName);
  next();
});

userSchema.index({ collegeKey: 1, collegeId: 1 }, { unique: true });
userSchema.index({ role: 1, collegeKey: 1, department: 1, year: 1 });

export const User = mongoose.model('User', userSchema);
