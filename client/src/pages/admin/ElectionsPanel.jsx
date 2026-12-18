import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Pencil, Send, Ban, BarChart3, Settings2, Eye } from 'lucide-react';
import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import { Alert, Chip, EmptyState, Modal, PhaseBadge } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import useAsync from '../../hooks/useAsync.js';
import * as admin from '../../services/adminService.js';
import { errorMessage, fieldErrors } from '../../services/api.js';
import { fmtWindow, fromLocalInput, toLocalInput } from '../../utils/format.js';
import ElectionDetail from './ElectionDetail.jsx';

const TYPES = [
  'Student Council',
  'Department Representative',
  'Class Representative',
  'Club / Society',
  'Hostel / Cultural',
  'General',
];

const csv = (v) => v.split(',').map((s) => s.trim()).filter(Boolean);

function ElectionForm({ election, defaultCollege, onClose, onSaved }) {
  const blank = {
    title: '', electionType: 'Student Council', position: '', description: '',
    collegeName: defaultCollege || '', registrationDeadline: '', startTime: '', endTime: '',
    departments: '', years: '', notes: '',
  };
  const [f, setF] = useState(election ? {
    title: election.title,
    electionType: election.electionType || 'Student Council',
    position: election.position,
    description: election.description || '',
    collegeName: election.collegeName || defaultCollege || '',
    registrationDeadline: toLocalInput(election.registrationDeadline),
    startTime: toLocalInput(election.startTime),
    endTime: toLocalInput(election.endTime),
    departments: (election.eligibilityCriteria?.departments || []).join(', '),
    years: (election.eligibilityCriteria?.years || []).join(', '),
    notes: election.eligibilityCriteria?.notes || '',
  } : blank);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (!f.title.trim() || !f.position.trim()) return setErr('Title and position are required.');
    if (!f.registrationDeadline || !f.startTime || !f.endTime) return setErr('Set the registration deadline, start time and end time.');
    const body = {
      title: f.title.trim(),
      electionType: f.electionType,
      position: f.position.trim(),
      description: f.description,
      registrationDeadline: fromLocalInput(f.registrationDeadline),
      startTime: fromLocalInput(f.startTime),
      endTime: fromLocalInput(f.endTime),
      eligibilityCriteria: { departments: csv(f.departments), years: csv(f.years), notes: f.notes.trim() },
    };
    if (new Date(body.endTime) <= new Date(body.startTime)) return setErr('End time must be after the start time.');
    if (new Date(body.registrationDeadline) > new Date(body.startTime)) return setErr('Registration deadline must be on or before the start time.');
    setBusy(true);
    try { const r = election ? await admin.updateElection(election._id, body) : await admin.createElection(body); onSaved(r.election); }
    catch (e2) { setErr([errorMessage(e2), ...fieldErrors(e2).map((d) => `${d.field}: ${d.message}`)].join(' ')); } finally { setBusy(false); }
  }
  const field = (k, label, type = 'text') => <div><label className="label" htmlFor={k}>{label}</label><input id={k} type={type} className="input" value={f[k]} onChange={set(k)} /></div>;
  return (
    <Modal title={election ? 'Edit election' : 'Create election'} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-3" noValidate>
        <Alert tone="error">{err}</Alert>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('title', 'Title')}
          <div>
            <label className="label" htmlFor="electionType">Election type</label>
            <select id="electionType" className="input" value={f.electionType} onChange={set('electionType')}>
              {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('position', 'Position')}
          <div>
            <label className="label" htmlFor="collegeName">College (scoped to your admin account)</label>
            <input id="collegeName" className="input bg-ink-50 text-text-soft" value={f.collegeName} disabled />
          </div>
        </div>
        <div><label className="label" htmlFor="description">Description</label><textarea id="description" rows={3} className="input" value={f.description} onChange={set('description')} /></div>
        <div className="grid gap-3 sm:grid-cols-3">
          {field('registrationDeadline', 'Registration deadline', 'datetime-local')}
          {field('startTime', 'Voting starts', 'datetime-local')}
          {field('endTime', 'Voting ends', 'datetime-local')}
        </div>
        <fieldset className="space-y-3 rounded-lg border border-ink-100 p-3">
          <legend className="px-1 text-sm font-semibold">Eligibility criteria (shown to voters)</legend>
          <div className="grid gap-3 sm:grid-cols-2">{field('departments', 'Branches / Departments (comma separated)')}{field('years', 'Academic years (comma separated)')}</div>
          {field('notes', 'Notes')}
          <p className="text-xs text-text-soft">These describe who the election is for. The actual voter list is set under "Candidates and voters".</p>
        </fieldset>
        <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save election'}</button></div>
      </form>
    </Modal>
  );
}

export default function ElectionsPanel({ initialId }) {
  const { user } = useAuth();
  const { data, error, loading, reload } = useAsync(admin.listElections, []);
  const [form, setForm] = useState(null);
  const [manage, setManage] = useState(initialId || null);
  const [msg, setMsg] = useState({ tone: 'success', text: '' });
  useEffect(() => { if (initialId) setManage(initialId); }, [initialId]);

  async function act(fn, ok) {
    setMsg({ tone: 'success', text: '' });
    try { await fn(); setMsg({ tone: 'success', text: ok }); reload(); } catch (e) { setMsg({ tone: 'error', text: errorMessage(e) }); }
  }

  if (manage) return <ElectionDetail id={manage} onBack={() => { setManage(null); reload(); }} />;
  if (loading) return <LoadingSpinner />;
  if (error) return <Alert tone="error">{error}</Alert>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold">Elections ({user?.collegeName})</h2>
          <p className="text-xs text-text-soft">Only students from {user?.collegeName} can view and vote in these elections.</p>
        </div>
        <button className="btn-primary" onClick={() => setForm('new')}><Plus className="h-4 w-4" /> New election</button>
      </div>
      <Alert tone={msg.tone}>{msg.text}</Alert>
      {!data.elections.length ? <EmptyState title="No elections yet" action={<button className="btn-primary" onClick={() => setForm('new')}>Create an election</button>}>Create one, add candidates and voters, then publish it.</EmptyState> : (
        <div className="space-y-3">
          {data.elections.map((e) => (
            <article key={e._id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">{e.title}</h3>
                    {e.electionType && <Chip tone="info">{e.electionType}</Chip>}
                  </div>
                  <p className="text-sm text-text-soft">{e.position} · {fmtWindow(e.startTime, e.endTime)}</p>
                  <p className="mt-1 text-xs text-text-soft">{e.eligibleVoters} eligible voters · {e.votedCount} voted</p>
                </div>
                <PhaseBadge phase={e.phase} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-secondary" onClick={() => setManage(e._id)}><Settings2 className="h-4 w-4" /> Candidates and voters</button>
                {['draft', 'upcoming'].includes(e.phase) && <button className="btn-ghost" onClick={() => setForm(e)}><Pencil className="h-4 w-4" /> Edit</button>}
                {e.phase === 'draft' && <button className="btn-primary" onClick={() => act(() => admin.publishElection(e._id), 'Published')}><Send className="h-4 w-4" /> Publish</button>}
                {['upcoming', 'active'].includes(e.phase) && <button className="btn-ghost text-bad" onClick={() => window.confirm('Cancel this election? This cannot be undone.') && act(() => admin.cancelElection(e._id), 'Cancelled')}><Ban className="h-4 w-4" /> Cancel</button>}
                {e.phase === 'completed' && <Link className="btn-secondary" to={`/elections/${e._id}/results`}><Eye className="h-4 w-4" /> View results</Link>}
                {e.phase === 'completed' && !e.resultsPublished && <button className="btn-primary" onClick={() => window.confirm('Publish results to all voters?') && act(() => admin.publishResults(e._id), 'Results published')}><BarChart3 className="h-4 w-4" /> Publish results</button>}
              </div>
            </article>
          ))}
        </div>
      )}
      {form && <ElectionForm election={form === 'new' ? null : form} defaultCollege={user?.collegeName} onClose={() => setForm(null)} onSaved={() => { setForm(null); setMsg({ tone: 'success', text: 'Saved' }); reload(); }} />}
    </div>
  );
}
