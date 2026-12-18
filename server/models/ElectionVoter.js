import mongoose from 'mongoose';

// Participation record ONLY. Never stores what the voter chose.
const electionVoterSchema = new mongoose.Schema(
  {
    electionId: { type: mongoose.Schema.Types.ObjectId, ref: 'Election', required: true },
    voterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hasVoted: { type: Boolean, default: false },
    votedAt: Date,
  },
  { timestamps: true }
);
electionVoterSchema.index({ electionId: 1, voterId: 1 }, { unique: true }); // one participation record per voter per election
electionVoterSchema.index({ voterId: 1 });

export const ElectionVoter = mongoose.model('ElectionVoter', electionVoterSchema);
