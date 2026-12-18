import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle, ShieldCheck, Camera, Fingerprint, Vote as VoteIcon } from 'lucide-react';
import CandidateCard from '../components/CandidateCard.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert, EmptyState, PhaseBadge } from '../components/ui.jsx';
import useAsync from '../hooks/useAsync.js';
import useServerNow from '../hooks/useServerNow.js';
import { getCandidates, getElection, getEligibility } from '../services/electionService.js';
import { fmtCountdown, fmtDateTime, fmtWindow } from '../utils/format.js';

const Row = ({ ok, children }) => (
  <li className="flex items-start gap-2 text-sm">
    {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-ok" aria-label="Met" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" aria-label="Not met" />}
    <span>{children}</span>
  </li>
);

export default function PreElectionRegister() {
  const { id } = useParams();
  const { data, error, loading } = useAsync(async () => {
    const [e, cands, elig] = await Promise.all([getElection(id), getCandidates(id), getEligibility(id)]);
    return { election: e.election, serverTime: e.serverTime, cands, elig };
  }, [id]);
  const now = useServerNow(data?.serverTime);

  if (loading) return <LoadingSpinner label="Loading election" />;
  if (error) return <Alert tone="error">{error}</Alert>;
  const { election: e, cands, elig } = data;
  const start = new Date(e.startTime), end = new Date(e.endTime);
  const faceReq = !!elig.requirements.faceVerification?.required;
  const ready = elig.canVote && (!faceReq || elig.requirements.hasReferencePhoto);
  const results = e.phase === 'completed' && e.resultsPublished;

  return (
    <div className="space-y-8">
      <header>
        <div className="flex flex-wrap items-center gap-3"><PhaseBadge phase={e.phase} /><span className="text-sm text-text-soft">{e.collegeName}</span></div>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{e.title}</h1>
        <p className="mt-1 text-text-soft">{e.position} · {fmtWindow(e.startTime, e.endTime)}</p>
        {e.description && <p className="mt-3 max-w-2xl">{e.description}</p>}
        <p className="mt-2 text-sm text-text-soft">Registration deadline: {fmtDateTime(e.registrationDeadline)}</p>
        {(e.eligibilityCriteria?.departments?.length > 0 || e.eligibilityCriteria?.years?.length > 0 || e.eligibilityCriteria?.notes) && (
          <p className="mt-1 text-sm text-text-soft">
            Eligibility: {[e.eligibilityCriteria.departments?.length ? `Departments ${e.eligibilityCriteria.departments.join(', ')}` : '', e.eligibilityCriteria.years?.length ? `Years ${e.eligibilityCriteria.years.join(', ')}` : '', e.eligibilityCriteria.notes].filter(Boolean).join(' · ')}
          </p>
        )}
        {e.phase === 'upcoming' && <p className="mt-3 text-sm font-semibold text-saffron">Voting opens in {fmtCountdown(start - now)}</p>}
        {e.phase === 'active' && <p className="mt-3 text-sm font-semibold text-ok">Voting closes in {fmtCountdown(end - now)}</p>}
      </header>

      <div className="grid gap-6 md:grid-cols-5">
        <section className="card space-y-3 p-5 md:col-span-3" aria-labelledby="elig">
          <h2 id="elig" className="text-lg font-bold">Your eligibility</h2>
          <ul className="space-y-2">
            <Row ok={elig.assigned}>{elig.assigned ? 'You are on this election’s voter list.' : 'You are not on this election’s voter list.'}</Row>
            <Row ok={!elig.hasVoted}>{elig.hasVoted ? 'You have already voted in this election.' : 'You have not voted yet.'}</Row>
            <Row ok={elig.phase === 'active'}>{elig.phase === 'active' ? 'Voting is open.' : elig.phase === 'upcoming' ? `Voting opens ${fmtDateTime(e.startTime)}.` : 'Voting is closed.'}</Row>
            {elig.requirements.faceVerification?.required && <Row ok={elig.requirements.hasReferencePhoto}>{elig.requirements.hasReferencePhoto ? 'Your official ID photo is on file.' : 'No ID photo on file. Ask the administrator to upload it.'}</Row>}
            <Row ok={elig.requirements.hasWebAuthnCredential}>{elig.requirements.hasWebAuthnCredential ? 'A device is registered for verification.' : 'No device registered yet. You will set one up during verification.'}</Row>
          </ul>
          <div className="pt-2">
            {ready ? (
              <Link to={`/elections/${id}/verify`} className="btn-primary"><VoteIcon className="h-4 w-4" /> Start verification</Link>
            ) : results ? (
              <Link to={`/elections/${id}/results`} className="btn-primary">View results</Link>
            ) : (
              <Alert tone={elig.hasVoted ? 'success' : 'warn'}>{elig.blockers[0]?.message || 'Complete the missing requirements above to vote.'}</Alert>
            )}
          </div>
        </section>

        <section className="card p-5 md:col-span-2" aria-labelledby="how">
          <h2 id="how" className="text-lg font-bold">How voting works</h2>
          <ol className="mt-3 space-y-3 text-sm">
            {faceReq && <li className="flex gap-3"><Camera className="h-5 w-5 shrink-0 text-ink-700" aria-hidden="true" /><span>Face check: three quick photos are compared with your college ID photo. Blink naturally.</span></li>}
            <li className="flex gap-3"><Fingerprint className="h-5 w-5 shrink-0 text-ink-700" aria-hidden="true" /><span>Device check: unlock with your phone or laptop’s fingerprint, face or PIN. Your device confirms it is you; this site never sees your fingerprint or face.</span></li>
            <li className="flex gap-3"><ShieldCheck className="h-5 w-5 shrink-0 text-ink-700" aria-hidden="true" /><span>Pick one candidate and confirm. Your ballot is encrypted and cannot be changed.</span></li>
          </ol>
        </section>
      </div>

      <section aria-labelledby="cands">
        <h2 id="cands" className="mb-3 text-xl font-bold">Candidates</h2>
        {cands.length ? <div className="grid gap-4 md:grid-cols-2">{cands.map((c) => <CandidateCard key={c._id} candidate={c} />)}</div> : <EmptyState title="No candidates yet" />}
      </section>
    </div>
  );
}
