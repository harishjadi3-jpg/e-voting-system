import { Election } from '../models/Election.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { WebAuthnCredential } from '../models/WebAuthnCredential.js';
import { HttpError } from '../utils/HttpError.js';
import { getPhase } from '../utils/electionTime.js';
import { faceStatus } from './faceVerificationService.js';

const MSG = {
  ADMIN_ACCOUNT: 'Admin accounts cannot vote. Use a separate eligible student account.',
  WRONG_COLLEGE: 'This election belongs to another college.',
  NOT_PUBLISHED: 'This election is not open for voting.',
  NOT_STARTED: 'Voting has not started yet.',
  ENDED: 'Voting has ended.',
  NOT_ASSIGNED: 'You are not an eligible voter in this election.',
  ALREADY_VOTED: 'You have already voted in this election.',
};

export async function getEligibility(user, election, now = new Date()) {
  const blockers = [];
  const add = (code) => blockers.push({ code, message: MSG[code] });
  const phase = getPhase(election, now);
  const isVoterRole = user.role === 'user';

  if (!isVoterRole) add('ADMIN_ACCOUNT');
  if (user.collegeKey !== election.collegeKey) add('WRONG_COLLEGE');
  if (election.status !== 'published') add('NOT_PUBLISHED');
  else if (phase === 'upcoming') add('NOT_STARTED');
  else if (phase === 'completed') add('ENDED');

  let assigned = false, hasVoted = false, hasWebAuthnCredential = false;
  if (isVoterRole && user.collegeKey === election.collegeKey) {
    const ev = await ElectionVoter.findOne({ electionId: election._id, voterId: user._id }).lean();
    assigned = !!ev;
    hasVoted = !!ev?.hasVoted;
    if (!assigned) add('NOT_ASSIGNED');
    else if (hasVoted) add('ALREADY_VOTED');
    hasWebAuthnCredential = (await WebAuthnCredential.countDocuments({ userId: user._id })) > 0;
  }
  return {
    electionId: String(election._id),
    phase,
    serverTime: now.toISOString(),
    assigned,
    hasVoted,
    canVote: blockers.length === 0,
    blockers,
    requirements: {
      hasReferencePhoto: !!user.profileImage?.contentType,
      hasWebAuthnCredential,
      faceVerification: faceStatus(),
    },
  };
}

export async function assertCanVote(user, electionId) {
  const election = await Election.findById(electionId);
  if (!election || election.collegeKey !== user.collegeKey) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const eligibility = await getEligibility(user, election);
  if (!eligibility.canVote) throw new HttpError(403, eligibility.blockers[0].message, eligibility.blockers[0].code);
  return { election, eligibility };
}
