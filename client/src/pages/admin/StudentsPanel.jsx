import { useRef, useState } from 'react';
import { Upload, Image as ImageIcon, Search, UserPlus, UserCheck, UserX } from 'lucide-react';
import AuthedImage from '../../components/AuthedImage.jsx';
import LoadingSpinner from '../../components/LoadingSpinner.jsx';
import { Alert, Chip, EmptyState, Modal } from '../../components/ui.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import useAsync from '../../hooks/useAsync.js';
import * as admin from '../../services/adminService.js';
import { errorMessage, fieldErrors } from '../../services/api.js';

function AddStudent({ collegeName, onDone }) {
  const blank = { collegeId: '', name: '', email: '', department: '', year: '', section: '', phone: '' };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState({ tone: 'error', text: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function submit(e) {
    e.preventDefault(); setMsg({ tone: 'error', text: '' });
    if (!f.collegeId.trim() || !f.name.trim() || !f.email.trim() || !f.department.trim() || !f.year.trim()) {
      return setMsg({ tone: 'error', text: 'College ID, Name, Email, Branch, and Year are required.' });
    }
    if (!/^\S+@\S+\.\S+$/.test(f.email)) return setMsg({ tone: 'error', text: 'Enter a valid email address.' });
    setBusy(true);
    try {
      await admin.createStudent(Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim()])));
      setF(blank);
      setMsg({ tone: 'success', text: `Student added to ${collegeName}. They can now activate their account.` });
      onDone();
    } catch (e2) {
      setMsg({ tone: 'error', text: [errorMessage(e2), ...fieldErrors(e2).map((d) => `${d.field}: ${d.message}`)].join(' ') });
    } finally { setBusy(false); }
  }
  const inp = (k, label, ph) => <div><label className="label" htmlFor={`as-${k}`}>{label}</label><input id={`as-${k}`} className="input" placeholder={ph} value={f[k]} onChange={set(k)} /></div>;
  return (
    <form onSubmit={submit} className="card space-y-3 p-4" noValidate>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Add one student</h3>
        <span className="text-xs font-medium text-ink-700">College: {collegeName}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {inp('collegeId', 'College ID / Roll No.', 'B200105')}
        {inp('name', 'Full name', 'Priya Sharma')}
        {inp('email', 'Email', 'priya@college.edu')}
        {inp('department', 'Branch / Department', 'CSE')}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {inp('year', 'Year', '3')}
        {inp('section', 'Section (optional)', 'A')}
        {inp('phone', 'Phone (optional)', '9876543210')}
      </div>
      <Alert tone={msg.tone}>{msg.text}</Alert>
      <button className="btn-primary" disabled={busy}><UserPlus className="h-4 w-4" /> {busy ? 'Adding…' : 'Add student'}</button>
    </form>
  );
}

function ImportCard({ collegeName, onDone }) {
  const sheet = useRef(); const photos = useRef();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [summary, setSummary] = useState(null);
  const [photoMsg, setPhotoMsg] = useState(null);

  async function doImport(e) {
    e.preventDefault(); setErr(''); setSummary(null);
    const f = sheet.current.files[0];
    if (!f) return setErr('Choose a .csv or .xlsx file.');
    const fd = new FormData(); fd.append('file', f);
    setBusy(true);
    try { setSummary((await admin.importStudents(fd)).summary); onDone(); } catch (e2) { setErr(errorMessage(e2)); } finally { setBusy(false); }
  }
  async function doPhotos() {
    const files = [...photos.current.files]; setPhotoMsg(null);
    if (!files.length) return setPhotoMsg({ tone: 'error', text: 'Choose photo files named like B200101.jpg.' });
    setBusy(true); let attached = 0; const warnings = [];
    try {
      for (let i = 0; i < files.length; i += 25) {
        const fd = new FormData(); files.slice(i, i + 25).forEach((f) => fd.append('photos', f));
        const r = await admin.uploadPhotos(fd); attached += r.attached; warnings.push(...r.warnings);
      }
      setPhotoMsg({ tone: warnings.length ? 'warn' : 'success', text: `Attached ${attached} photo(s).${warnings.length ? ' Problems: ' + warnings.slice(0, 5).map((w) => `${w.file} (${w.error})`).join('; ') + (warnings.length > 5 ? ` and ${warnings.length - 5} more` : '') : ''}` });
      onDone();
    } catch (e) { setPhotoMsg({ tone: 'error', text: errorMessage(e) }); } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <form onSubmit={doImport} className="card space-y-3 p-4">
        <h3 className="font-bold">Import students ({collegeName})</h3>
        <p className="text-sm text-text-soft">CSV or Excel with columns <code className="rounded bg-ink-50 px-1">collegeId,name,email,department,year</code> (optional: <code className="rounded bg-ink-50 px-1">section,phone</code>). Automatically assigned to {collegeName}.</p>
        <input ref={sheet} type="file" accept=".csv,.xlsx" className="text-sm" aria-label="Student file" />
        <Alert tone="error">{err}</Alert>
        <button className="btn-primary" disabled={busy}><Upload className="h-4 w-4" /> {busy ? 'Working…' : 'Import'}</button>
        {summary && (
          <div className="space-y-2 text-sm" role="status">
            <Alert tone="success" title={`${summary.imported} imported of ${summary.totalRows} rows`}>{summary.skippedDuplicates.length} skipped duplicates · {summary.errors.length} errors · {summary.studentsMissingPhoto} students still need a photo</Alert>
            {[...summary.errors.map((x) => [`Row ${x.row}`, x.error]), ...summary.skippedDuplicates.map((x) => [x.row ? `Row ${x.row}` : x.collegeId, x.reason])].length > 0 && (
              <details className="rounded-lg border border-ink-100 p-2"><summary className="cursor-pointer font-medium">Show details</summary>
                <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto text-xs">{[...summary.errors.map((x) => [`Row ${x.row}`, x.error]), ...summary.skippedDuplicates.map((x) => [x.row ? `Row ${x.row}` : x.collegeId, x.reason])].map(([a, b], i) => <li key={i}><strong>{a}:</strong> {b}</li>)}</ul></details>)}
          </div>
        )}
      </form>
      <div className="card space-y-3 p-4">
        <h3 className="font-bold">Upload ID photos</h3>
        <p className="text-sm text-text-soft">Name each file after the student's college ID, for example <code className="rounded bg-ink-50 px-1">B200101.jpg</code>. JPEG or PNG, up to 1 MB each. Photos are never shown publicly.</p>
        <input ref={photos} type="file" accept="image/jpeg,image/png" multiple className="text-sm" aria-label="ID photos" />
        <button className="btn-primary" onClick={doPhotos} disabled={busy}><ImageIcon className="h-4 w-4" /> Upload photos</button>
        {photoMsg && <Alert tone={photoMsg.tone}>{photoMsg.text}</Alert>}
      </div>
    </div>
  );
}

export default function StudentsPanel() {
  const { user } = useAuth();
  const [q, setQ] = useState(''); const [dept, setDept] = useState(''); const [year, setYear] = useState(''); const [status, setStatus] = useState('');
  const [applied, setApplied] = useState({ q: '', department: '', year: '', status: '' }); const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => admin.listStudents({ ...Object.fromEntries(Object.entries(applied).filter(([, v]) => v)), page, limit: 25 }), [applied, page]);
  const [view, setView] = useState(null);
  const fileRef = useRef(); const [target, setTarget] = useState(null); const [msg, setMsg] = useState('');

  async function replacePhoto(file) {
    if (!file || !target) return;
    const fd = new FormData(); fd.append('photo', file);
    try { await admin.putStudentPhoto(target._id, fd); setMsg(''); reload(); } catch (e) { setMsg(errorMessage(e)); } finally { setTarget(null); fileRef.current.value = ''; }
  }

  async function toggle(s) {
    setMsg('');
    try { await admin.setStudentStatus(s._id, !s.isActive); reload(); } catch (e) { setMsg(errorMessage(e)); }
  }

  return (
    <div className="space-y-6">
      <ImportCard collegeName={user?.collegeName} onDone={reload} />
      <AddStudent collegeName={user?.collegeName} onDone={reload} />
      <section aria-labelledby="stl" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="stl" className="text-xl font-bold">{user?.collegeName} Students {data && <span className="text-base font-normal text-text-soft">({data.total})</span>}</h2>
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); setApplied({ q, department: dept, year, status }); }} className="flex flex-wrap gap-2">
            <input className="input !w-48" placeholder="Search name, ID, email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search students" />
            <input className="input !w-28" placeholder="Branch" value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Branch filter" />
            <input className="input !w-20" placeholder="Year" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year filter" />
            <select className="input !w-auto" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Account status filter"><option value="">Any status</option><option value="active">Active</option><option value="inactive">Deactivated</option></select>
            <button className="btn-secondary" aria-label="Apply filters"><Search className="h-4 w-4" /></button>
          </form>
        </div>
        <Alert tone="error">{msg || error}</Alert>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => replacePhoto(e.target.files[0])} />
        {loading ? <LoadingSpinner /> : !data?.students.length ? <EmptyState title="No students found">Import a spreadsheet above to add students.</EmptyState> : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[780px]"><thead><tr className="border-b border-ink-100"><th className="th">College ID</th><th className="th">Name & College</th><th className="th">Branch & Year</th><th className="th">Account</th><th className="th">Status</th><th className="th">ID photo</th></tr></thead>
              <tbody>{data.students.map((s) => (
                <tr key={s._id} className="border-b border-ink-50">
                  <td className="td font-medium">{s.collegeId}</td>
                  <td className="td">{s.name}<div className="text-xs text-text-soft">{s.email} · {s.collegeName}</div></td>
                  <td className="td">{s.department}, Y{s.year}{s.section ? ` (${s.section})` : ''}</td>
                  <td className="td">{s.accountClaimed ? <Chip tone="ok">Activated</Chip> : <Chip>Not activated</Chip>}</td>
                  <td className="td"><button className={`inline-flex items-center gap-1 text-sm font-semibold underline ${s.isActive ? 'text-ok' : 'text-bad'}`} onClick={() => toggle(s)} aria-label={`${s.isActive ? 'Deactivate' : 'Activate'} ${s.name}`}>{s.isActive ? <><UserCheck className="h-4 w-4" /> Active</> : <><UserX className="h-4 w-4" /> Deactivated</>}</button></td>
                  <td className="td"><div className="flex items-center gap-2">{s.hasPhoto ? <button className="text-sm font-semibold text-ink-700 underline" onClick={() => setView(s)}>View</button> : <Chip tone="warn">Missing</Chip>}<button className="text-sm text-text-soft underline" onClick={() => { setTarget(s); fileRef.current.click(); }}>{s.hasPhoto ? 'Replace' : 'Upload'}</button></div></td>
                </tr>))}</tbody></table>
            <div className="flex items-center justify-between p-3 text-sm"><span className="text-text-soft">Page {data.page} of {Math.max(1, Math.ceil(data.total / data.limit))}</span>
              <div className="flex gap-2"><button className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><button className="btn-secondary" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</button></div></div>
          </div>
        )}
      </section>
      {view && <Modal title={view.name} onClose={() => setView(null)}><AuthedImage path={`/admin/students/${view._id}/photo`} name={view.name} className="mx-auto max-h-80 w-full rounded-lg" /><div className="mt-4 text-right"><button className="btn-secondary" onClick={() => setView(null)}>Close</button></div></Modal>}
    </div>
  );
}
