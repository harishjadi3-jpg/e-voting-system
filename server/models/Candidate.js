import mongoose from 'mongoose';

const candidateSchema = new mongoose.Schema(
  {
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Election', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    manifesto: { type: String, trim: true, maxlength: 3000, default: '' },
    bio: { type: String, trim: true, maxlength: 500, default: '' },
    profileImage: {
      type: new mongoose.Schema({ data: { type: Buffer, select: false }, contentType: String }, { _id: false }),
      default: undefined,
    },
    nominationStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.hasPhoto = !!ret.profileImage?.contentType;
        delete ret.profileImage;
        delete ret.__v;
        return ret;
      },
    },
  }
);
candidateSchema.index({ electionId: 1, userId: 1 }, { unique: true }); // one nomination per person per election
candidateSchema.index({ electionId: 1, nominationStatus: 1 });

export const Candidate = mongoose.model('Candidate', candidateSchema);
