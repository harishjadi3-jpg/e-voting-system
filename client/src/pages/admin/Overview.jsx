import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import { Alert, EmptyState, PhaseBadge } from '../../components/ui.jsx';
import useAsync from '../../hooks/useAsync.js';
import * as admin from '../../services/adminService.js';
import { fmtWindow } from '../../utils/format.js';

export default function Overview({ onOpenElection }) {
  const { data, error, loading, reload } = useAsync(admin.dashboard, []);
  if (loading) return <LoadingSpinner />;
  if (error) return <div className="space-y-3"><Alert tone="error">{error}</Alert><button className="btn-secondary" onClick={reload}>Retry</button></div>;
  const t = data.totals;
  const tiles = [['Registered students', t.students], ['Total elections', t.elections], ['Voting now', t.active], ['Upcoming', t.upcoming], ['Completed', t.completed], ['Approved candidates', t.candidates], ['Eligible voter slots', t.eligibleVoters], ['Votes cast', t.votesCast], ['Overall turnout', `${t.overallTurnoutPercent}%`]];
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {tiles.map(([k, v]) => <div key={k} className="card p-4"><p className="text-3xl font-extrabold tabular-nums">{v}</p><p className="text-sm text-text-soft">{k}</p></div>)}
      </div>
      <section aria-labelledby="part">
        <h2 id="part" className="mb-3 text-xl font-bold">Participation by election</h2>
        {!data.elections.length ? <EmptyState title="No elections yet">Create your first election in the Elections tab.</EmptyState> : (
          <div className="card divide-y divide-ink-100">
            {data.elections.map((e) => {
              const pct = e.eligibleVoters ? Math.round((e.votedCount / e.eligibleVoters) * 100) : 0;
              return (
                <button key={e._id} onClick={() => onOpenElection(e._id)} className="block w-full p-4 text-left hover:bg-ink-50">
                  <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">{e.title}</span><PhaseBadge phase={e.phase} /></div>
                  <p className="text-sm text-text-soft">{fmtWindow(e.startTime, e.endTime)}</p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-ink-100" role="img" aria-label={`${pct}% turnout`}><div className="h-full bg-ink-700" style={{ width: `${pct}%` }} /></div>
                    <span className="text-xs tabular-nums text-text-soft">{e.votedCount}/{e.eligibleVoters} voted</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
