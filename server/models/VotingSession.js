import mongoose from 'mongoose';

// Server-side record that a user passed face + WebAuthn for ONE election, and the single-use voting token id.
const sessionSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  electionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  faceVerifiedAt: Date,
  webauthnVerifiedAt: Date,
  jti: String,
  used: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});
sessionSchema.index({ userId: 1, electionId: 1 }, { unique: true });

export const VotingSession = mongoose.model('VotingSession', sessionSchema);
