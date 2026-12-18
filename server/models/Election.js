import mongoose from 'mongoose';
import { getPhase } from '../utils/electionTime.js';
import { normalizeCollegeKey } from '../utils/college.js';

export const ELECTION_TYPES = [
  'Student Council',
  'Department Representative',
  'Class Representative',
  'Club / Society',
  'Hostel / Cultural',
  'General',
];

const electionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    electionType: { type: String, trim: true, maxlength: 80, default: 'Student Council' },
    position: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    collegeName: { type: String, required: true, trim: true, maxlength: 150 },
    collegeKey: { type: String, required: true, trim: true, maxlength: 160, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    registrationDeadline: { type: Date, required: true },
    startTime: { type: Date, required: true },
    endTime: { type: Date, required: true },
    status: { type: String, enum: ['draft', 'published', 'cancelled'], default: 'draft' },
    eligibilityCriteria: {
      departments: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
      years: { type: [{ type: String, trim: true, maxlength: 20 }], default: [] },
      notes: { type: String, trim: true, maxlength: 500, default: '' },
    },
    resultsPublished: { type: Boolean, default: false },
    resultsPublishedAt: Date,
  },
  { timestamps: true }
);

electionSchema.index({ collegeKey: 1, status: 1, startTime: 1 });
electionSchema.index({ createdBy: 1 });

electionSchema.pre('validate', function (next) {
  if (this.collegeName) this.collegeKey = normalizeCollegeKey(this.collegeName);
  if (this.endTime <= this.startTime) return next(new Error('endTime must be after startTime'));
  if (this.registrationDeadline > this.startTime) return next(new Error('registrationDeadline must be on or before startTime'));
  next();
});

electionSchema.methods.view = function (now = new Date()) {
  const o = this.toObject();
  delete o.__v;
  return { ...o, phase: getPhase(this, now) };
};

export const Election = mongoose.model('Election', electionSchema);
