import mongoose from 'mongoose';

// Single-use WebAuthn challenges. Consumed with findOneAndDelete => replay protection.
const challengeSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  type: { type: String, enum: ['registration', 'authentication'], required: true },
  electionId: { type: mongoose.Schema.Types.ObjectId },
  challenge: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
});

export const Challenge = mongoose.model('Challenge', challengeSchema);
