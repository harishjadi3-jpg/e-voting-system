import mongoose from 'mongoose';
import crypto from 'crypto';

// No voterId. No timestamps. Random UUID _id (an ObjectId would embed a creation time that could be
// correlated with ElectionVoter.votedAt).
const voteSchema = new mongoose.Schema(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Election', required: true, index: true },
    encryptedBallot: {
      ciphertext: { type: String, required: true },
      iv: { type: String, required: true },
      authTag: { type: String, required: true },
      keyVersion: { type: Number, required: true },
    },
  },
  { timestamps: false, versionKey: false }
);

export const Vote = mongoose.model('Vote', voteSchema);
