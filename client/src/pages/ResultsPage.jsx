import { Link, useParams } from 'react-router-dom';
import { Trophy } from 'lucide-react';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert } from '../components/ui.jsx';
import useAsync from '../hooks/useAsync.js';
import { getResults } from '../services/electionService.js';
import { useAuth } from '../context/AuthContext.jsx';

export default function ResultsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { data, error, loading, code } = useAsync(() => getResults(id), [id]);
  const back = user.role === 'admin' ? '/admin' : `/elections/${id}`;

  if (loading) return <LoadingSpinner label="Counting ballots" />;
  if (error) return (
    <div className="mx-auto max-w-lg space-y-4">
      <Alert tone={code === 'RESULTS_NOT_AVAILABLE' || code === 'RESULTS_NOT_PUBLISHED' ? 'info' : 'error'} title={code === 'RESULTS_NOT_AVAILABLE' ? 'Results are not available yet' : code === 'RESULTS_NOT_PUBLISHED' ? 'Results are not published yet' : undefined}>{error}</Alert>
      <Link className="btn-secondary" to={back}>Back</Link>
    </div>
  );

  const { election: e, results, totals, participation, published, winners, isTie } = data; // winners/ties/percentages are computed by the server
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-3xl font-extrabold">{e.title}: results</h1>
        <p className="text-text-soft">{e.position}</p>
        {!published && <Alert tone="warn" className="mt-3">Only administrators can see these results until they are published.</Alert>}
      </header>
      {winners.length > 0 && (
        <div className="card flex items-center gap-3 border-ink-700 bg-ink-50 p-5">
          <Trophy className="h-8 w-8 text-ink-700" aria-hidden="true" />
          <div><p className="text-sm text-text-soft">{isTie ? 'Tie between' : 'Winner'}</p><p className="text-xl font-extrabold">{winners.map((w) => w.name).join(' & ')}</p></div>
        </div>
      )}
      {totals.validBallots === 0 && <Alert tone="info" title="No valid votes were cast">There is no winner for this election.</Alert>}
      <section className="card divide-y divide-ink-100" aria-label="Vote totals">
        {results.map((r) => {
          const pct = r.percent;
          return (
            <div key={r.candidateId} className="p-4">
              <div className="flex items-baseline justify-between gap-3"><span className="font-semibold">{r.name}</span><span className="text-sm tabular-nums">{r.votes} votes · {pct}%</span></div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-ink-100" role="img" aria-label={`${pct} percent`}><div className="h-full rounded-full bg-ink-700" style={{ width: `${pct}%` }} /></div>
            </div>
          );
        })}
      </section>
      <section className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4" aria-label="Participation">
        {[['Valid votes', totals.validBallots], ['Eligible voters', participation.eligibleVoters], ['Voted', participation.voted], ['Turnout', `${participation.turnoutPercent}%`]].map(([k, v]) => (
          <div key={k} className="card p-4"><p className="text-2xl font-extrabold tabular-nums">{v}</p><p className="text-xs text-text-soft">{k}</p></div>
        ))}
      </section>
      {totals.invalidBallots > 0 && <Alert tone="warn">{totals.invalidBallots} ballot(s) could not be counted as valid.</Alert>}
      <Link className="btn-secondary" to={back}>Back</Link>
    </div>
  );
}
