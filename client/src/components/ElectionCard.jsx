import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, Tag } from 'lucide-react';
import { PhaseBadge, Chip } from './ui.jsx';
import { fmtWindow } from '../utils/format.js';

export default function ElectionCard({ election: e }) {
  return (
    <Link
      to={`/elections/${e._id}`}
      className="card block p-5 transition-all hover:border-ink-700/60 hover:shadow-lg hover:shadow-sky-400/10"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            {e.electionType && (
              <span className="inline-flex items-center gap-1 rounded border border-ink-700/30 bg-ink-50 px-2 py-0.5 text-xs font-semibold text-ink-700">
                <Tag className="h-3 w-3" /> {e.electionType}
              </span>
            )}
          </div>
          <h3 className="text-lg font-bold leading-snug text-text">{e.title}</h3>
          <p className="text-sm text-text-soft">{e.position} · {e.collegeName}</p>
        </div>
        <PhaseBadge phase={e.phase} />
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm text-text-soft">
        <CalendarClock className="h-4 w-4 shrink-0 text-ink-700" aria-hidden="true" /> {fmtWindow(e.startTime, e.endTime)}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {e.hasVoted ? <Chip tone="ok"><CheckCircle2 className="h-3 w-3" /> You voted</Chip>
          : e.assigned ? <Chip tone="info">You can vote here</Chip>
          : <Chip tone="warn">Not on the voter list</Chip>}
        {e.phase === 'completed' && e.resultsPublished && <Chip tone="info">Results published</Chip>}
      </div>
    </Link>
  );
}