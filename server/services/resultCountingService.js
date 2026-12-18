import { Candidate } from '../models/Candidate.js';
import { Vote } from '../models/Vote.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { decryptBallot } from './ballotEncryptionService.js';

/**
 * Authorized counting: only invoked from the results controller after the election has ended.
 * Decrypts in memory, aggregates, and returns totals only. No per-ballot output, no voter linkage.
 */
export async function countElection(election) {
  const candidates = await Candidate.find({ electionId: election._id, nominationStatus: 'approved' }).populate('userId', 'name department');
  const tally = new Map(candidates.map((c) => [String(c._id), 0]));
  let valid = 0, invalid = 0;

  for await (const v of Vote.find({ electionId: election._id }).lean().cursor()) {
    try {
      const { candidateId } = decryptBallot(v.encryptedBallot, election._id);
      const key = String(candidateId);
      if (tally.has(key)) { tally.set(key, tally.get(key) + 1); valid++; } // candidate must belong to THIS election
      else invalid++;
    } catch {
      invalid++; // tampered / wrong-election / unreadable ballot
    }
  }

  const [eligible, voted] = await Promise.all([
    ElectionVoter.countDocuments({ electionId: election._id }),
    ElectionVoter.countDocuments({ electionId: election._id, hasVoted: true }),
  ]);

  const results = candidates
    .map((c) => ({ candidateId: c._id, name: c.userId?.name ?? 'Unknown', department: c.userId?.department, votes: tally.get(String(c._id)) }))
    .sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));

  const top = results.length ? results[0].votes : 0;
  const winners = top > 0 ? results.filter((r) => r.votes === top) : []; // zero votes => no winner; equal tops => tie
  const pct = (n) => (valid ? Math.round((n / valid) * 1000) / 10 : 0);
  const withPct = results.map((r) => ({ ...r, percent: pct(r.votes) }));

  return {
    results: withPct,
    winners: winners.map((w) => ({ candidateId: w.candidateId, name: w.name, votes: w.votes })),
    isTie: winners.length > 1,
    totals: { validBallots: valid, invalidBallots: invalid, totalBallots: valid + invalid },
    participation: { eligibleVoters: eligible, voted, turnoutPercent: eligible ? Math.round((voted / eligible) * 1000) / 10 : 0 },
    integrity: { ballotsMatchParticipation: valid + invalid === voted },
  };
}
