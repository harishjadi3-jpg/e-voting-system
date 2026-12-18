import { useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams, Link } from 'react-router-dom';
import { CheckCircle2, Timer } from 'lucide-react';
import CandidateCard from '../components/CandidateCard.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert, Modal } from '../components/ui.jsx';
import useAsync from '../hooks/useAsync.js';
import { getCandidates, getElection } from '../services/electionService.js';
import { submitVote, voteToken } from '../services/votingService.js';
import { errorMessage, errorCode } from '../services/api.js';
import { fmtCountdown } from '../utils/format.js';

export default function VotingBallot() {
  const { id } = useParams();
  const nav = useNavigate();
  const [token] = useState(() => voteToken.get(id));
  const { data, error, loading } = useAsync(async () => ({ e: (await getElection(id)).election, cands: await getCandidates(id) }), [id]);
  const [selected, setSelected] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const [left, setLeft] = useState(token ? token.expiresAt - Date.now() : 0);

  useEffect(() => {
    if (!token || done) return;
    const t = setInterval(() => setLeft(token.expiresAt - Date.now()), 1000);
    return () => clearInterval(t);
  }, [token, done]);

  if (!token && !done) return <Navigate to={`/elections/${id}/verify`} replace />;
  if (loading) return <LoadingSpinner label="Loading ballot" />;
  if (error) return <Alert tone="error">{error}</Alert>;

  if (done) return (
    <div className="card mx-auto mt-6 max-w-md space-y-3 p-8 text-center">
      <CheckCircle2 className="mx-auto h-14 w-14 text-ok" aria-hidden="true" />
      <h1 className="text-2xl font-extrabold">Vote recorded</h1>
      <p className="text-sm text-text-soft">Your ballot for {data.e.title} was encrypted and stored. You can't change it, and no one can see how you voted.</p>
      <Link className="btn-primary" to="/elections">Back to elections</Link>
    </div>
  );

  const expired = left <= 0;
  const chosen = data.cands.find((c) => c._id === selected);

  async function cast() {
    setBusy(true); setErr('');
    try { await submitVote(id, selected); setConfirming(false); setDone(true); }
    catch (e) {
      setConfirming(false);
      if (e.expiredToken || ['VOTING_AUTH_INVALID', 'VOTING_AUTH_REQUIRED'].includes(errorCode(e))) { voteToken.clear(); nav(`/elections/${id}/verify`, { replace: true }); return; }
      setErr(errorMessage(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-3xl font-extrabold">{data.e.title}</h1><p className="text-text-soft">Choose one candidate for {data.e.position}.</p></div>
        <p className={`flex items-center gap-1.5 text-sm font-semibold ${left < 60000 ? 'text-bad' : 'text-text-soft'}`}><Timer className="h-4 w-4" aria-hidden="true" /> {expired ? 'Session expired' : `Ballot session: ${fmtCountdown(left)}`}</p>
      </header>
      <Alert tone="error">{err}</Alert>
      {expired && <Alert tone="warn" title="Your ballot session ran out">Verify again to get a new one. <Link className="font-semibold underline" to={`/elections/${id}/verify`}>Verify again</Link></Alert>}
      <fieldset disabled={expired}>
        <legend className="sr-only">Candidates</legend>
        <div className="grid gap-4 md:grid-cols-2">
          {data.cands.map((c) => <CandidateCard key={c._id} candidate={c} selectable selected={selected === c._id} onSelect={setSelected} />)}
        </div>
      </fieldset>
      <div className="sticky bottom-0 -mx-4 border-t border-ink-100 bg-paper/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <p className="text-sm text-text-soft">{chosen ? <>Selected: <strong className="text-text">{chosen.name}</strong></> : 'No candidate selected'}</p>
          <button className="btn-primary" disabled={!selected || expired} onClick={() => setConfirming(true)}>Review and confirm</button>
        </div>
      </div>
      {confirming && (
        <Modal title="Confirm your vote" onClose={() => !busy && setConfirming(false)}>
          <p className="text-sm">You are voting for <strong>{chosen.name}</strong> as {data.e.position}. Once you cast it, it cannot be changed.</p>
          <div className="mt-5 flex justify-end gap-2">
            <button className="btn-secondary" onClick={() => setConfirming(false)} disabled={busy}>Go back</button>
            <button className="btn-primary" onClick={cast} disabled={busy}>{busy ? 'Casting…' : 'Cast vote'}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
