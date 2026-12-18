import { useState } from 'react';
import { Vote, Building2, GraduationCap } from 'lucide-react';
import ElectionCard from '../components/ElectionCard.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import { Alert, EmptyState } from '../components/ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import useAsync from '../hooks/useAsync.js';
import { listElections } from '../services/electionService.js';

function Group({ title, items, empty }) {
  return (
    <section aria-labelledby={title}>
      <h2 id={title} className="mb-3 text-xl font-bold">{title}</h2>
      {items.length ? <div className="grid gap-4 md:grid-cols-2">{items.map((e) => <ElectionCard key={e._id} election={e} />)}</div> : <p className="text-sm text-text-soft">{empty}</p>}
    </section>
  );
}

export default function HomeElections() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(listElections, []);
  const [selectedType, setSelectedType] = useState('ALL');

  if (loading) return <LoadingSpinner label="Loading your college elections" />;
  if (error) return <div className="space-y-3"><Alert tone="error">{error}</Alert><button className="btn-secondary" onClick={reload}>Retry</button></div>;

  const all = data.elections || [];
  const typesPresent = [...new Set(all.map((e) => e.electionType).filter(Boolean))];
  const filtered = selectedType === 'ALL' ? all : all.filter((e) => e.electionType === selectedType);
  const by = (p) => filtered.filter((e) => e.phase === p);

  return (
    <div className="space-y-6">
      {/* Student College & Branch Identity Banner */}
      <div className="card flex flex-wrap items-center justify-between gap-4 bg-ink-50/60 p-4">
        <div className="flex items-center gap-3">
          <Building2 className="h-6 w-6 text-ink-700" />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-700">Your Institution</p>
            <h2 className="text-lg font-extrabold text-white">{user?.collegeName || data.collegeName}</h2>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm text-text-soft">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#0B1535] px-2.5 py-1 font-medium text-text shadow-sm">
            <GraduationCap className="h-4 w-4 text-ink-700" />
            ID: <strong>{user?.collegeId}</strong>
          </span>
          {user?.department && (
            <span className="rounded-md bg-[#0B1535] px-2.5 py-1 font-medium text-text shadow-sm">
              Branch: <strong>{user.department}</strong>
            </span>
          )}
          {user?.year && (
            <span className="rounded-md bg-[#0B1535] px-2.5 py-1 font-medium text-text shadow-sm">
              Year: <strong>{user.year}</strong>{user?.section ? ` · Sec ${user.section}` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Vote className="h-7 w-7 text-ink-700" aria-hidden="true" />
          <h1 className="text-3xl font-extrabold">College Elections</h1>
        </div>
        {typesPresent.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by election type">
            <button
              onClick={() => setSelectedType('ALL')}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedType === 'ALL' ? 'bg-ink-700 text-white' : 'bg-ink-50 text-text-soft hover:text-text'}`}
            >
              All types ({all.length})
            </button>
            {typesPresent.map((t) => (
              <button
                key={t}
                onClick={() => setSelectedType(t)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ${selectedType === t ? 'bg-ink-700 text-white' : 'bg-ink-50 text-text-soft hover:text-text'}`}
              >
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {!all.length ? (
        <EmptyState title="No elections published yet">
          When {user?.collegeName || 'your college'} publishes an election, it will appear here. Elections from other colleges are hidden.
        </EmptyState>
      ) : (
        <div className="space-y-8">
          <Group title="Voting open now" items={by('active')} empty="No election is open right now." />
          <Group title="Coming up" items={by('upcoming')} empty="Nothing scheduled." />
          <Group title="Closed" items={by('completed')} empty="No closed elections yet." />
        </div>
      )}
    </div>
  );
}
