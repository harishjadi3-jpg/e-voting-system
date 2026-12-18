import { useState } from 'react';
import { ArrowLeft, Check, Search, Trash2, UserPlus, Users, X } from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import { Alert, Chip, EmptyState, PhaseBadge } from '../../components/ui.jsx';
import useAsync from '../../hooks/useAsync.js';
import * as admin from '../../services/adminService.js';
import { errorMessage } from '../../services/api.js';
import { fmtWindow } from '../../utils/format.js';

function Candidates({ id, locked }) {
  const { data, loading, error, reload } = useAsync(() => admin.listCandidates(id), [id]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [pick, setPick] = useState(null);
  const [manifesto, setManifesto] = useState('');
  const [bio, setBio] = useState('');
  const [photo, setPhoto] = useState(null);
  const [msg, setMsg] = useState({ tone: 'error', text: '' });

  async function search(e) {
    e.preventDefault();
    try { setResults((await admin.listStudents({ q, limit: 8, includeAdmins: true })).students); } catch (e2) { setMsg({ tone: 'error', text: errorMessage(e2) }); }
  }
  async function add() {
    setMsg({ tone: 'error', text: '' });
    const fd = new FormData(); fd.append('userId', pick._id); fd.append('manifesto', manifesto); fd.append('bio', bio); if (photo) fd.append('photo', photo);
    try { await admin.addCandidate(id, fd); setPick(null); setManifesto(''); setBio(''); setPhoto(null); setResults([]); setQ(''); reload(); }
    catch (e) { setMsg({ tone: 'error', text: errorMessage(e) }); }
  }
  async function remove(cid) { try { await admin.deleteCandidate(id, cid); reload(); } catch (e) { setMsg({ tone: 'error', text: errorMessage(e) }); } }
  async function setStatus(cid, nominationStatus) { setMsg({ tone: 'error', text: '' }); try { await admin.updateCandidate(id, cid, { nominationStatus }); reload(); } catch (e) { setMsg({ tone: 'error', text: errorMessage(e) }); } }

  if (loading) return <LoadingSpinner />;
  if (error) return <Alert tone="error">{error}</Alert>;
  const tone = { approved: 'ok', pending: 'warn', rejected: 'bad' };
  return (
    <div className="space-y-4">
      <Alert tone={msg.tone}>{msg.text}</Alert>
      {!data.candidates.length ? <EmptyState title="No candidates yet">Search for an existing account below to nominate it.</EmptyState> : (
        <ul className="card divide-y divide-ink-100">{data.candidates.map((c) => (
          <li key={c._id} className="flex flex-wrap items-center justify-between gap-2 p-3">
            <div><p className="font-semibold">{c.user?.name} {c.user?.role === 'admin' && <Chip tone="warn">Admin account</Chip>} <Chip tone={tone[c.nominationStatus]}>{c.nominationStatus}</Chip></p><p className="text-sm text-text-soft">{c.user?.collegeId} · {c.user?.department}</p></div>
            {!locked && (
              <div className="flex items-center gap-1">
                {c.nominationStatus !== 'approved' && <button className="btn-ghost !px-2 text-ok" onClick={() => setStatus(c._id, 'approved')} aria-label={`Approve ${c.user?.name}`}><Check className="h-4 w-4" /> Approve</button>}
                {c.nominationStatus !== 'rejected' && <button className="btn-ghost !px-2 text-saffron" onClick={() => setStatus(c._id, 'rejected')} aria-label={`Reject ${c.user?.name}`}><X className="h-4 w-4" /> Reject</button>}
                <button className="btn-ghost text-bad" onClick={() => remove(c._id)} aria-label={`Remove ${c.user?.name}`}><Trash2 className="h-4 w-4" /></button>
              </div>
            )}
          </li>))}</ul>
      )}
      {!locked && (
        <section className="card space-y-3 p-4" aria-label="Add candidate">
          <h3 className="font-bold">Add a candidate</h3>
          <form onSubmit={search} className="flex gap-2"><input className="input" placeholder="Search by name, email or college ID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search accounts" /><button className="btn-secondary">Search</button></form>
          {!pick && results.length > 0 && <ul className="divide-y divide-ink-100 rounded-lg border border-ink-100">{results.map((s) => (
            <li key={s._id}><button className="flex w-full items-center justify-between p-2.5 text-left text-sm hover:bg-ink-50" onClick={() => setPick(s)}><span>{s.name} <span className="text-text-soft">({s.collegeId})</span></span>{s.role === 'admin' && <Chip tone="warn">Admin</Chip>}</button></li>))}</ul>}
          {pick && (
            <div className="space-y-3 rounded-lg bg-ink-50 p-3">
              <p className="text-sm">Nominating <strong>{pick.name}</strong> <button className="ml-2 text-xs underline" onClick={() => setPick(null)}>change</button></p>
              <input className="input" placeholder="Short bio (optional, up to 500 characters)" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} aria-label="Short bio" />
              <textarea className="input" rows={3} placeholder="Manifesto (optional)" value={manifesto} onChange={(e) => setManifesto(e.target.value)} maxLength={3000} aria-label="Manifesto" />
              <div><label className="label" htmlFor="cphoto">Candidate photo (optional, JPEG or PNG, up to 1 MB)</label><input id="cphoto" type="file" accept="image/jpeg,image/png" onChange={(e) => setPhoto(e.target.files[0] || null)} className="text-sm" /></div>
              <button className="btn-primary" onClick={add}><UserPlus className="h-4 w-4" /> Add candidate</button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Voters({ id, locked }) {
  const [page, setPage] = useState(1);
  const [q, setQ] = useState('');
  const [dept, setDept] = useState('');
  const [voted, setVoted] = useState('');
  const [applied, setApplied] = useState({ q: '', dept: '', voted: '' });
  const { data, loading, error, reload } = useAsync(() => admin.listVoters(id, { page, q: applied.q || undefined, department: applied.dept || undefined, voted: applied.voted || undefined }), [id, page, applied]);
  const [mode, setMode] = useState('department');
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState({ tone: 'success', text: '' });

  async function assign(e) {
    e.preventDefault(); setMsg({ tone: 'success', text: '' });
    const body = mode === 'all' ? { all: true } : mode === 'department' ? { department: value.trim() } : mode === 'year' ? { year: value.trim() } : { collegeIds: value.split(/[\s,]+/).filter(Boolean) };
    try { const r = (await admin.assignVoters(id, body)).result; setMsg({ tone: 'success', text: `Added ${r.added}. Already assigned: ${r.alreadyAssigned}. Rejected (not students): ${r.rejectedNotStudents}.` }); setValue(''); reload(); }
    catch (e2) { setMsg({ tone: 'error', text: errorMessage(e2) }); }
  }
  async function remove(vid) { try { await admin.removeVoter(id, vid); reload(); } catch (e) { setMsg({ tone: 'error', text: errorMessage(e) }); } }

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data && loading) return <LoadingSpinner />;
  return (
    <div className="space-y-4">
      <Alert tone={msg.tone}>{msg.text}</Alert>
      {!locked && (
        <form onSubmit={assign} className="card space-y-3 p-4">
          <h3 className="font-bold">Assign eligible voters</h3>
          <div className="flex flex-wrap gap-2">
            <select className="input !w-auto" value={mode} onChange={(e) => { setMode(e.target.value); setValue(''); }} aria-label="Assignment method">
              <option value="department">By department</option><option value="year">By year</option><option value="ids">By college IDs</option><option value="all">All students</option>
            </select>
            {mode !== 'all' && <input className="input flex-1" value={value} onChange={(e) => setValue(e.target.value)} required placeholder={mode === 'ids' ? 'STU001, STU002, …' : mode === 'year' ? 'e.g. 2' : 'e.g. CSE'} aria-label="Value" />}
            <button className="btn-primary"><Users className="h-4 w-4" /> Assign</button>
          </div>
          <p className="text-xs text-text-soft">Only student (user) accounts can be assigned. Admin accounts are always excluded.</p>
        </form>
      )}
      <form onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied({ q, dept, voted }); }} className="flex flex-wrap gap-2" aria-label="Filter voters">
        <input className="input flex-1" placeholder="Search name, ID or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search voters" />
        <input className="input !w-32" placeholder="Department" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department filter" />
        <select className="input !w-auto" value={voted} onChange={(e) => setVoted(e.target.value)} aria-label="Voting status filter"><option value="">All</option><option value="true">Voted</option><option value="false">Not voted</option></select>
        <button className="btn-secondary" aria-label="Apply filters"><Search className="h-4 w-4" /></button>
      </form>
      {!data.voters.length ? <EmptyState title={applied.q || applied.dept || applied.voted ? 'No voters match these filters' : 'No eligible voters yet'} /> : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[480px]"><thead><tr className="border-b border-ink-100"><th className="th">Student</th><th className="th">Department</th><th className="th">Status</th><th className="th" /></tr></thead>
            <tbody>{data.voters.map((v) => (
              <tr key={v._id} className="border-b border-ink-50"><td className="td">{v.voter?.name} <span className="text-text-soft">({v.voter?.collegeId})</span></td><td className="td">{v.voter?.department}</td>
                <td className="td">{v.hasVoted ? <Chip tone="ok">Voted</Chip> : <Chip>Not yet</Chip>}</td>
                <td className="td text-right">{!locked && !v.hasVoted && <button className="btn-ghost !p-1.5 text-bad" onClick={() => remove(v.voter._id)} aria-label={`Remove ${v.voter?.name}`}><Trash2 className="h-4 w-4" /></button>}</td></tr>))}</tbody></table>
          <div className="flex items-center justify-between p-3 text-sm"><span className="text-text-soft">Showing {data.voters.length} of {data.total}</span>
            <div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-secondary" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</button></div></div>
          <p className="px-3 pb-3 text-xs text-text-soft">The list shows who voted, never what they chose.</p>
        </div>
      )}
    </div>
  );
}

function Stats({ id }) {
  const { data, loading, error } = useAsync(() => admin.statistics(id), [id]);
  if (loading) return <LoadingSpinner />;
  if (error) return <Alert tone="error">{error}</Alert>;
  const s = data.statistics;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[['Eligible voters', s.eligibleVoters], ['Voted', s.voted], ['Not voted', s.notVoted], ['Turnout', `${s.turnoutPercent}%`]].map(([k, v]) => <div key={k} className="card p-4"><p className="text-2xl font-extrabold tabular-nums">{v}</p><p className="text-sm text-text-soft">{k}</p></div>)}</div>
      <Alert tone="info">Candidate totals stay hidden until the election ends. Individual ballots are never visible to administrators.</Alert>
    </div>
  );
}

export default function ElectionDetail({ id, onBack }) {
  const { data, loading, error } = useAsync(() => admin.getElection(id), [id]);
  const [tab, setTab] = useState('candidates');
  if (loading) return <LoadingSpinner />;
  if (error) return <Alert tone="error">{error}</Alert>;
  const e = data.election;
  const locked = !['draft', 'upcoming'].includes(e.phase);
  return (
    <div className="space-y-4">
      <button className="btn-ghost -ml-3" onClick={onBack}><ArrowLeft className="h-4 w-4" /> All elections</button>
      <header><div className="flex flex-wrap items-center gap-3"><h2 className="text-2xl font-extrabold">{e.title}</h2><PhaseBadge phase={e.phase} /></div><p className="text-sm text-text-soft">{e.position} · {fmtWindow(e.startTime, e.endTime)}</p>
        {locked && <Alert tone="info" className="mt-3">Candidates and voters can't be changed once voting has started.</Alert>}</header>
      <div role="tablist" className="flex gap-1 border-b border-ink-100">{[['candidates', 'Candidates'], ['voters', 'Eligible voters'], ['stats', 'Participation']].map(([k, l]) => (
        <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`border-b-2 px-4 py-2 text-sm font-semibold ${tab === k ? 'border-ink-700 text-ink-700' : 'border-transparent text-text-soft'}`}>{l}</button>))}</div>
      {tab === 'candidates' && <Candidates id={id} locked={locked} />}
      {tab === 'voters' && <Voters id={id} locked={locked} />}
      {tab === 'stats' && <Stats id={id} />}
    </div>
  );
}
